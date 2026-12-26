import "server-only";
import { setTimeout as pause } from "node:timers/promises";
import { z } from "zod";
import { mercadoPagoConfig } from "./mercado-pago-config";
import {
  InvalidNoticeError,
  RefundRefusedError,
  type Notice,
  type Payment,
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
  outcome: string;
  body: unknown;
};

const { ordersUrl, orderLifetime } = mercadoPagoConfig;
const failedStatuses = ["failed", "canceled", "expired"];
const openStatuses = ["created", "processing", "action_required"];

const orderId = z.string().regex(/^ORD[A-Z0-9]{10,60}$/);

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

function describeOutcome(status: number, body: unknown): string {
  const code = refusalSchema.safeParse(body).data?.errors[0].code;
  return code ? `HTTP ${status} ${code}` : `HTTP ${status}`;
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
    const mayRetry = status === 423 || status >= 500;
    return { ok, mayRetry, outcome: describeOutcome(status, body), body };
  } catch (error) {
    if (error instanceof TypeError || error instanceof DOMException)
      return { ok: false, mayRetry: true, outcome: error.name, body: null };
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

function toPayment(order: Order): Payment {
  const paid = read(order, paidSchema);
  return {
    providerReference: order.id,
    totalInCentimos: paid.total_amount,
    paidInCentimos: paid.total_paid_amount,
    currency: paid.currency,
  };
}

function toNotice(order: Order): Notice | undefined {
  const { id, status, status_detail: detail } = order;
  const notice = {
    noticeId: `${id}:${status}:${detail}`,
    purchaseId: order.external_reference,
  };
  if (status === "processed" && detail === "accredited")
    return { ...notice, status: "paid", payment: toPayment(order) };
  if (failedStatuses.includes(status)) return { ...notice, status: "failed" };
  if (!openStatuses.includes(status))
    console.warn("A Mercado Pago order changed nothing", id, status, detail);
  return undefined;
}

export function mercadoPagoProvider(settings: Settings): PaymentProvider {
  const isRefusedTest = (id: string) =>
    id.startsWith("ORDTST") && !settings.acceptsTestOrders;

  return {
    needsPayerEmail: true,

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
      if (new URL(request.url).searchParams.get("type") !== "order") {
        console.warn("A Mercado Pago notice isn't about an order", dataId);
        return undefined;
      }
      const id = orderId.safeParse(dataId).data;
      if (!id) throw new InvalidNoticeError("Not an order id");
      if (isRefusedTest(id)) {
        console.warn("A Mercado Pago test order was ignored", id);
        return undefined;
      }
      const answer = await send(`${ordersUrl}/${id}`, {}, settings);
      return toNotice(read(acceptedBody(answer), orderSchema));
    },

    async refund() {
      throw new RefundRefusedError("Mercado Pago refunds aren't built yet");
    },
  };
}
