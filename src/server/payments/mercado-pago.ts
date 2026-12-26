import "server-only";
import { setTimeout as pause } from "node:timers/promises";
import { z } from "zod";
import { mercadoPagoConfig, mercadoPagoOrderId } from "./mercado-pago-config";
import {
  InvalidNoticeError,
  RefundRefusedError,
  type Notice,
  type NoticeStatus,
  type Payment,
  type PaymentMethod,
  type PaymentProvider,
} from "./provider";
import { isSigned } from "./signature";

type Settings = {
  accessToken: string;
  webhookSecret: string;
  acceptsTestOrders: boolean;
  timeoutMs: number;
  retryDelayMs: number;
};

type Answer = {
  ok: boolean;
  mayRetry: boolean;
  isRefusal: boolean;
  code?: string;
  outcome: string;
  body: unknown;
};

const { ordersUrl, orderLifetime } = mercadoPagoConfig;
const failedStatuses = ["failed", "canceled", "expired"];
const openStatuses = ["created", "processing", "action_required"];
const statusByOrderState: Partial<
  Record<string, Exclude<NoticeStatus, "paid">>
> = {
  "processed:partially_refunded": "partially_refunded",
  "charged_back:in_process": "charged_back",
  "charged_back:settled": "charged_back",
  "charged_back:reimbursed": "reimbursed",
};
const chargebackTopic = "topic_chargebacks_wh";
const undecidedHttpStatuses = [401, 403, 408, 423, 425, 429];
const acceptedRefundCodes = [
  "order_refund_already_in_process",
  "order_already_refunded",
];
const usedKeyCode = "idempotency_key_already_used";

const orderId = z.string().regex(mercadoPagoOrderId);
const cardTypes = ["credit_card", "debit_card"];

const chargebackSchema = z.object({ data: z.object({ id: orderId }) });

const createdSchema = z.object({
  id: orderId,
  checkout_url: z.url({ protocol: /^https$/ }),
});

const orderSchema = z.looseObject({
  id: orderId,
  external_reference: z.string().min(1),
  status: z.string(),
  status_detail: z.string(),
});

type Order = z.infer<typeof orderSchema>;

const amountSchema = z
  .string()
  .regex(/^\d{1,9}(\.\d{1,2})?$/)
  .transform((soles) => {
    const [whole, rest = ""] = soles.split(".");
    return Number(whole) * 100 + Number(rest.padEnd(2, "0"));
  });

const paidSchema = z.object({
  total_amount: amountSchema,
  total_paid_amount: amountSchema,
  currency: z.string().min(1),
});

const methodSchema = z.object({
  transactions: z.object({
    payments: z.tuple([
      z.object({
        payment_method: z.object({ id: z.string(), type: z.string() }),
      }),
    ]),
  }),
});

const refusalSchema = z.object({
  errors: z
    .tuple([z.object({ code: z.string().regex(/^[a-z_]{1,60}$/) })])
    .rest(z.unknown()),
});

const signedSchema = z.object({
  dataId: z.string().min(1),
  requestId: z.string().min(1),
  ts: z.string().min(1),
  v1: z.string().min(1),
});

function toSoles(centimos: number): string {
  const rest = String(centimos % 100).padStart(2, "0");
  return `${Math.trunc(centimos / 100)}.${rest}`;
}

function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
}

function isRefusal(status: number): boolean {
  return (
    status >= 400 && status < 500 && !undecidedHttpStatuses.includes(status)
  );
}

async function send(
  url: string,
  init: RequestInit,
  { accessToken, timeoutMs }: Settings,
): Promise<Answer> {
  try {
    const response = await fetch(url, {
      ...init,
      cache: "no-store",
      headers: { ...init.headers, authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const { ok, status } = response;
    const body = parseJson(await response.text());
    const code = refusalSchema.safeParse(body).data?.errors[0].code;
    return {
      ok,
      mayRetry: status === 423 || status >= 500,
      isRefusal: isRefusal(status),
      code,
      outcome: code ? `HTTP ${status} ${code}` : `HTTP ${status}`,
      body,
    };
  } catch (error) {
    if (error instanceof TypeError || error instanceof DOMException)
      return {
        ok: false,
        mayRetry: true,
        isRefusal: false,
        outcome: error.name,
        body: null,
      };
    throw error;
  }
}

function read<Schema extends z.ZodType>(
  body: unknown,
  schema: Schema,
): z.infer<Schema> {
  const answer = schema.safeParse(body);
  if (answer.success) return answer.data;
  const fields = answer.error.issues.map(({ path }) => path.join("."));
  throw new Error(`Mercado Pago's answer can't be read: ${fields.join(", ")}`);
}

function acceptedBody({ ok, outcome, body }: Answer): unknown {
  if (ok) return body;
  throw new Error(`Mercado Pago refused or didn't answer: ${outcome}`);
}

async function readOrder(id: string, settings: Settings): Promise<Order> {
  const answer = await send(`${ordersUrl}/${id}`, {}, settings);
  return read(acceptedBody(answer), orderSchema);
}

function confirmSignature(request: Request, secret: string): string {
  const signature = request.headers.get("x-signature") ?? "";
  const signed = signedSchema.safeParse({
    ...Object.fromEntries(
      signature.split(",").map((part) => part.trim().split("=", 2)),
    ),
    dataId: new URL(request.url).searchParams.get("data.id"),
    requestId: request.headers.get("x-request-id"),
  });
  if (!signed.success) throw new InvalidNoticeError("Incomplete signature");
  const { dataId, requestId, ts, v1 } = signed.data;
  const text = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
  if (!isSigned(secret, text, v1))
    throw new InvalidNoticeError("Wrong signature");
  return dataId;
}

function toMethod(order: Order): PaymentMethod | undefined {
  const method =
    methodSchema.safeParse(order).data?.transactions.payments[0].payment_method;
  if (method?.id === "yape") return "yape";
  return method && cardTypes.includes(method.type) ? "card" : undefined;
}

function toPayment(order: Order): Payment {
  const paid = read(order, paidSchema);
  return {
    providerReference: order.id,
    totalInCentimos: paid.total_amount,
    paidInCentimos: paid.total_paid_amount,
    currency: paid.currency,
    method: toMethod(order),
  };
}

function toNotice(order: Order): Notice | undefined {
  const { id, status, status_detail: detail } = order;
  const state = `${status}:${detail}`;
  const notice = {
    noticeId: `${id}:${state}`,
    purchaseId: order.external_reference,
  };
  if (status === "processed" && detail === "accredited")
    return { ...notice, status: "paid", payment: toPayment(order) };
  if (failedStatuses.includes(status)) return { ...notice, status: "failed" };
  if (status === "refunded") return { ...notice, status: "refunded" };
  const known = statusByOrderState[state];
  if (known) return { ...notice, status: known };
  if (!openStatuses.includes(status))
    console.warn("A Mercado Pago order changed nothing", id, status, detail);
  return undefined;
}

async function chargedBackOrderId(
  request: Request,
): Promise<string | undefined> {
  const body = chargebackSchema.safeParse(parseJson(await request.text()));
  return body.data?.data.id;
}

export function mercadoPagoProvider(settings: Settings): PaymentProvider {
  const isRefusedTest = (id: string) =>
    id.startsWith("ORDTST") && !settings.acceptsTestOrders;

  return {
    needsPayerEmail: true,
    site: "Mercado Pago",

    async startPurchase({
      purchaseId,
      amountInCentimos,
      returnUrl,
      payerEmail,
    }) {
      const total = toSoles(amountInCentimos);
      const order = {
        type: "online",
        processing_mode: "manual",
        total_amount: total,
        external_reference: purchaseId,
        expiration_time: orderLifetime,
        payer: { email: payerEmail },
        items: [
          { title: "Créditos de encaja", quantity: 1, unit_price: total },
        ],
        config: {
          online: {
            success_url: returnUrl,
            failure_url: returnUrl,
            pending_url: returnUrl,
            auto_return: "approved",
          },
          payment_method: {
            not_allowed_types: ["ticket", "atm"],
            max_installments: 1,
          },
        },
      };
      const init = {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-idempotency-key": purchaseId,
        },
        body: JSON.stringify(order),
      };
      const first = await send(ordersUrl, init, settings);
      if (first.mayRetry) await pause(settings.retryDelayMs);
      const answer = first.mayRetry
        ? await send(ordersUrl, init, settings)
        : first;
      const { id, checkout_url } = read(acceptedBody(answer), createdSchema);
      if (isRefusedTest(id))
        throw new Error("Mercado Pago created a test order in production");
      return { checkoutUrl: checkout_url, providerReference: id };
    },

    async confirmNotice(request) {
      const dataId = confirmSignature(request, settings.webhookSecret);
      const topic = new URL(request.url).searchParams.get("type");
      if (topic !== "order" && topic !== chargebackTopic) {
        console.warn("A Mercado Pago notice isn't about an order", dataId);
        return undefined;
      }
      const signedId = orderId.safeParse(dataId).data;
      const id =
        topic === chargebackTopic
          ? (signedId ?? (await chargedBackOrderId(request)))
          : signedId;
      if (!id) throw new InvalidNoticeError("Not an order id");
      if (isRefusedTest(id)) {
        console.warn("A Mercado Pago test order was ignored", id);
        return undefined;
      }
      return toNotice(await readOrder(id, settings));
    },

    async refund({ purchaseId, providerReference, attempt }) {
      const init = {
        method: "POST",
        headers: { "x-idempotency-key": `refund:${purchaseId}:${attempt}` },
      };
      const url = `${ordersUrl}/${providerReference}/refund`;
      const answer = await send(url, init, settings);
      const { ok, code, outcome } = answer;
      if (ok || (code && acceptedRefundCodes.includes(code))) return;
      if (!answer.isRefusal)
        throw new Error(`Mercado Pago didn't decide the refund: ${outcome}`);
      const { status } = await readOrder(providerReference, settings);
      if (status === "refunded") return;
      if (code === usedKeyCode)
        throw new Error(`An earlier refund request has no result: ${outcome}`);
      throw new RefundRefusedError(`Mercado Pago refused: ${outcome}`);
    },
  };
}
