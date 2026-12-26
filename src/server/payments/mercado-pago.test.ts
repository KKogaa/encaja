// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mercadoPagoProvider } from "./mercado-pago";
import { InvalidNoticeError, RefundRefusedError } from "./provider";
import { sign } from "./signature";

const settings = {
  accessToken: "invented-token",
  webhookSecret: "invented-secret",
  acceptsTestOrders: false,
  timeoutMs: 1000,
  retryDelayMs: 0,
};
const provider = mercadoPagoProvider(settings);
const orderId = "ORD01ABCDEFGHJKMNPQRSTVWXYZ";
const testOrderId = "ORDTST01ABCDEFGHJKMNPQRSTV";
const email = "renter@example.com";
const answer = vi.fn<typeof fetch>();

beforeEach(() => {
  answer.mockReset();
  vi.stubGlobal("fetch", answer);
});

describe("creating an order", () => {
  const checkoutUrl = "https://www.mercadopago.com.pe/checkout/invented";
  const created = (id = orderId) =>
    Response.json({ id, checkout_url: checkoutUrl }, { status: 201 });
  const refused = (status: number, body: unknown = {}) =>
    Response.json(body, { status });

  const start = (amountInCentimos = 1500, using = provider) =>
    using.startPurchase({
      purchaseId: "purchase-1",
      amountInCentimos,
      currency: "PEN",
      returnUrl: "https://a.test/compras/purchase-1",
      payerEmail: email,
    });

  const sent = (call: number) => {
    const [url, init] = answer.mock.calls[call]!;
    return {
      url,
      method: init?.method,
      headers: new Headers(init?.headers),
      body: JSON.parse(String(init?.body)),
    };
  };

  it("asks for the pack's total and returns the checkout", async () => {
    answer.mockResolvedValueOnce(created());

    expect(await start()).toEqual({ checkoutUrl, providerReference: orderId });

    const { url, method, headers, body } = sent(0);
    expect([method, url]).toEqual([
      "POST",
      "https://api.mercadopago.com/v1/orders",
    ]);
    expect(headers.get("authorization")).toBe("Bearer invented-token");
    expect(headers.get("x-idempotency-key")).toBe("purchase-1");
    expect(body).toMatchObject({
      type: "online",
      processing_mode: "manual",
      total_amount: "15.00",
      external_reference: "purchase-1",
      expiration_time: "P1D",
      payer: { email },
      items: [{ quantity: 1, unit_price: "15.00" }],
      config: {
        online: { success_url: "https://a.test/compras/purchase-1" },
        payment_method: {
          not_allowed_types: ["ticket", "atm"],
          max_installments: 1,
        },
      },
    });
  });

  it.each([
    [5, "0.05"],
    [1990, "19.90"],
    [123456, "1234.56"],
  ])("writes %i céntimos as %s soles", async (centimos, soles) => {
    answer.mockResolvedValueOnce(created());

    await start(centimos);

    expect(sent(0).body.total_amount).toBe(soles);
  });

  it.each<[string, () => Promise<Response>]>([
    ["HTTP 423", async () => refused(423)],
    ["HTTP 500", async () => refused(500)],
    [
      "a network failure",
      async () => {
        throw new TypeError("fetch failed");
      },
    ],
    [
      "a timeout",
      async () => {
        throw new DOMException("Too slow", "TimeoutError");
      },
    ],
  ])("tries once more with the same key after %s", async (_case, failure) => {
    answer.mockImplementationOnce(failure).mockResolvedValueOnce(created());

    await expect(start()).resolves.toMatchObject({ checkoutUrl });

    expect(sent(1)).toEqual(sent(0));
  });

  it("gives up after the second failure", async () => {
    answer.mockImplementation(async () => refused(500));

    await expect(start()).rejects.toThrow("HTTP 500");
    expect(answer).toHaveBeenCalledTimes(2);
  });

  it.each([400, 401, 409])(
    "doesn't try again after HTTP %i",
    async (status) => {
      answer.mockImplementation(async () => refused(status));

      await expect(start()).rejects.toThrow(`HTTP ${status}`);
      expect(answer).toHaveBeenCalledTimes(1);
    },
  );

  it("reports the error's code and nothing that was sent", async () => {
    const errors = [{ code: "invalid_email", message: `${email} is wrong` }];
    answer.mockResolvedValueOnce(refused(400, { errors }));

    const error: Error = await start().then(
      () => expect.unreachable(),
      (reason) => reason,
    );

    expect(error.message).toContain("HTTP 400 invalid_email");
    expect(String(error.stack)).not.toContain(email);
    expect(error.cause).toBeUndefined();
  });

  it.each([
    ["an order without a checkout", { id: orderId }],
    [
      "a checkout that isn't https",
      { id: orderId, checkout_url: "http://a.test" },
    ],
    ["an unknown kind of id", { id: "123", checkout_url: checkoutUrl }],
  ])("refuses %s", async (_case, body) => {
    answer.mockResolvedValueOnce(Response.json(body));

    await expect(start()).rejects.toThrow("can't be read");
  });

  it("opens a test order only where they are accepted", async () => {
    answer.mockImplementation(async () => created(testOrderId));
    const sandbox = mercadoPagoProvider({
      ...settings,
      acceptsTestOrders: true,
    });

    await expect(start()).rejects.toThrow("test order");
    await expect(start(1500, sandbox)).resolves.toMatchObject({ checkoutUrl });
  });
});

describe("confirming a notice", () => {
  type Parts = {
    id?: string | null;
    type?: string;
    requestId?: string | null;
    signature?: string;
    signedId?: string;
    bodyId?: string;
  };

  function notice({
    id = orderId,
    type = "order",
    requestId = "request-1",
    signedId = id ?? "",
    signature,
    bodyId,
  }: Parts = {}) {
    const text = `id:${signedId.toLowerCase()};request-id:${requestId};ts:1742505638683;`;
    const v1 = sign(settings.webhookSecret, text).toString("hex");
    const url = new URL("https://a.test/api/payments/notices");
    url.searchParams.set("type", type);
    if (id) url.searchParams.set("data.id", id);
    const headers = new Headers({
      "x-signature": signature ?? `ts=1742505638683,v1=${v1}`,
    });
    if (requestId) headers.set("x-request-id", requestId);
    const body = JSON.stringify({ data: { id: bodyId, status: "processed" } });
    return new Request(url, { method: "POST", headers, body });
  }

  const order = (changes: Record<string, unknown> = {}) =>
    Response.json({
      id: orderId,
      external_reference: "purchase-1",
      status: "processed",
      status_detail: "accredited",
      total_amount: "15.00",
      total_paid_amount: "15.00",
      currency: "PEN",
      ...changes,
    });

  it("reads the order and returns what was paid", async () => {
    answer.mockResolvedValueOnce(order());

    expect(await provider.confirmNotice(notice())).toEqual({
      noticeId: `${orderId}:processed:accredited`,
      purchaseId: "purchase-1",
      status: "paid",
      payment: {
        providerReference: orderId,
        totalInCentimos: 1500,
        paidInCentimos: 1500,
        currency: "PEN",
      },
    });
    const [url, init] = answer.mock.calls[0]!;
    expect(url).toBe(`https://api.mercadopago.com/v1/orders/${orderId}`);
    expect(new Headers(init?.headers).get("authorization")).toBe(
      "Bearer invented-token",
    );
  });

  it.each<[string, { id: string; type: string }[], string | undefined]>([
    ["Yape", [{ id: "yape", type: "debit_card" }], "yape"],
    ["a credit card", [{ id: "visa", type: "credit_card" }], "card"],
    ["a debit card", [{ id: "debmaster", type: "debit_card" }], "card"],
    [
      "anything else",
      [{ id: "account_money", type: "account_money" }],
      undefined,
    ],
    [
      "two payments",
      [
        { id: "visa", type: "credit_card" },
        { id: "yape", type: "debit_card" },
      ],
      undefined,
    ],
  ])("states the method paid with %s", async (_paid, methods, method) => {
    const payments = methods.map((payment_method) => ({ payment_method }));
    answer.mockResolvedValueOnce(order({ transactions: { payments } }));

    expect(await provider.confirmNotice(notice())).toMatchObject({
      status: "paid",
      payment: { method },
    });
  });

  it("reads amounts without decimals", async () => {
    answer.mockResolvedValueOnce(
      order({ total_amount: "15", total_paid_amount: "19.90" }),
    );

    expect(await provider.confirmNotice(notice())).toMatchObject({
      payment: { totalInCentimos: 1500, paidInCentimos: 1990 },
    });
  });

  it.each<[string, Parts]>([
    ["no order id", { id: null }],
    ["no request id", { requestId: null }],
    ["no signature", { signature: "" }],
    ["no time", { signature: "v1=ab" }],
    ["no digest", { signature: "ts=1742505638683" }],
    ["a wrong digest", { signature: `ts=1742505638683,v1=${"ab".repeat(32)}` }],
    ["a short digest", { signature: "ts=1742505638683,v1=ab" }],
    ["another order's signature", { signedId: testOrderId }],
    ["a signed id that isn't an order's", { id: "../payments/1" }],
  ])("refuses %s without reading the order", async (_case, parts) => {
    await expect(provider.confirmNotice(notice(parts))).rejects.toThrow(
      InvalidNoticeError,
    );
    expect(answer).not.toHaveBeenCalled();
  });

  it("ignores other topics and logs them", async () => {
    const warn = vi.spyOn(console, "warn").mockReset();
    warn.mockImplementation(() => {});
    const other = notice({ type: "payment", id: "123" });

    expect(await provider.confirmNotice(other)).toBeUndefined();
    expect(warn).toHaveBeenCalledWith(expect.any(String), "123");
    expect(answer).not.toHaveBeenCalled();
  });

  it.each(["failed", "canceled", "expired"])(
    "reports a %s order as failed",
    async (status) => {
      answer.mockResolvedValueOnce(order({ status, status_detail: "any" }));

      expect(await provider.confirmNotice(notice())).toEqual({
        noticeId: `${orderId}:${status}:any`,
        purchaseId: "purchase-1",
        status: "failed",
      });
    },
  );

  it.each([
    ["processed", "partially_refunded", "partially_refunded"],
    ["charged_back", "in_process", "charged_back"],
    ["charged_back", "settled", "charged_back"],
    ["charged_back", "reimbursed", "reimbursed"],
  ])("reports %s / %s as %s", async (status, detail, reported) => {
    answer.mockResolvedValueOnce(order({ status, status_detail: detail }));

    expect(await provider.confirmNotice(notice())).toEqual({
      noticeId: `${orderId}:${status}:${detail}`,
      purchaseId: "purchase-1",
      status: reported,
    });
  });

  it.each<[string, Parts]>([
    ["its signed id", { id: orderId }],
    ["its body", { id: "123456", bodyId: orderId }],
  ])(
    "reads the order that a chargeback notice names in %s",
    async (_, parts) => {
      const chargedBack = {
        status: "charged_back",
        status_detail: "in_process",
      };
      answer.mockResolvedValueOnce(order(chargedBack));
      const type = "topic_chargebacks_wh";

      const confirmed = await provider.confirmNotice(
        notice({ type, ...parts }),
      );

      expect(confirmed).toMatchObject({ status: "charged_back" });
      expect(answer.mock.calls[0]![0]).toBe(
        `https://api.mercadopago.com/v1/orders/${orderId}`,
      );
    },
  );

  it.each<[string, Parts]>([
    ["a wrong signature", { bodyId: orderId, signature: "ts=1,v1=ab" }],
    ["no order", { bodyId: "../payments/1" }],
  ])("refuses a chargeback notice with %s", async (_case, parts) => {
    const type = "topic_chargebacks_wh";
    const refused = notice({ type, id: "123456", ...parts });

    await expect(provider.confirmNotice(refused)).rejects.toThrow(
      InvalidNoticeError,
    );
    expect(answer).not.toHaveBeenCalled();
  });

  it("reports an order that was refunded in full", async () => {
    const refunded = { status: "refunded", status_detail: "refunded" };
    answer.mockResolvedValueOnce(order(refunded));

    expect(await provider.confirmNotice(notice())).toEqual({
      noticeId: `${orderId}:refunded:refunded`,
      purchaseId: "purchase-1",
      status: "refunded",
    });
  });

  it.each([
    ["created", "created", 0],
    ["processing", "in_review", 0],
    ["action_required", "waiting_payment", 0],
    ["processed", "something_new", 1],
    ["charged_back", "something_new", 1],
    ["something_new", "unknown", 1],
  ])("changes nothing for %s / %s", async (status, detail, warnings) => {
    const warn = vi.spyOn(console, "warn").mockReset();
    warn.mockImplementation(() => {});
    answer.mockResolvedValueOnce(order({ status, status_detail: detail }));

    expect(await provider.confirmNotice(notice())).toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(warnings);
  });

  it.each<[string, () => Promise<Response>]>([
    [
      "a timeout",
      async () => {
        throw new DOMException("Too slow", "TimeoutError");
      },
    ],
    ["HTTP 500", async () => new Response("down", { status: 500 })],
    ["HTTP 404", async () => new Response(null, { status: 404 })],
    ["a page instead of JSON", async () => new Response("<html>")],
    ["no currency", async () => order({ currency: undefined })],
    ["an unreadable amount", async () => order({ total_amount: "15.505" })],
  ])(
    "fails after %s, so that the notice is sent again",
    async (_case, reply) => {
      answer.mockImplementation(reply);

      const failure = await provider.confirmNotice(notice()).then(
        () => expect.unreachable(),
        (error: unknown) => error,
      );

      expect(failure).toBeInstanceOf(Error);
      expect(failure).not.toBeInstanceOf(InvalidNoticeError);
      expect(answer).toHaveBeenCalledTimes(1);
    },
  );

  it("ignores a test order in production without reading it", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const confirmed = await provider.confirmNotice(notice({ id: testOrderId }));

    expect(confirmed).toBeUndefined();
    expect(answer).not.toHaveBeenCalled();
  });
});

describe("refunding an order", () => {
  const refund = (attempt = 1) =>
    provider.refund({
      purchaseId: "purchase-1",
      providerReference: orderId,
      attempt,
    });

  const refused = (status: number, code: string) =>
    Response.json({ errors: [{ code, message: "Invented" }] }, { status });

  const order = (status: string, detail: string) =>
    Response.json({
      id: orderId,
      external_reference: "purchase-1",
      status,
      status_detail: detail,
    });

  const keyOf = (call: number) =>
    new Headers(answer.mock.calls[call]![1]?.headers).get("x-idempotency-key");

  const failureOf = (asked: Promise<void>) =>
    asked.then(
      () => expect.unreachable(),
      (error: unknown) => error,
    );

  it("asks for the whole payment", async () => {
    answer.mockResolvedValueOnce(order("refunded", "refunded"));

    await refund();

    expect(answer).toHaveBeenCalledTimes(1);
    const [url, init] = answer.mock.calls[0]!;
    expect(url).toBe(`https://api.mercadopago.com/v1/orders/${orderId}/refund`);
    expect(init?.method).toBe("POST");
    expect(init?.body).toBeUndefined();
    expect(new Headers(init?.headers).get("authorization")).toBe(
      "Bearer invented-token",
    );
  });

  it("repeats an attempt's key and changes it for the next attempt", async () => {
    answer.mockImplementation(async () => order("refunded", "refunded"));

    await refund(1);
    await refund(1);
    await refund(2);

    expect(keyOf(1)).toBe(keyOf(0));
    expect(keyOf(2)).not.toBe(keyOf(0));
  });

  it.each([
    [400, "order_refund_already_in_process"],
    [409, "order_refund_already_in_process"],
    [409, "order_already_refunded"],
  ])("accepts HTTP %i %s", async (status, code) => {
    answer.mockResolvedValueOnce(refused(status, code));

    await expect(refund()).resolves.toBeUndefined();
  });

  it.each(["cannot_refund_order", "idempotency_key_already_used"])(
    "accepts %s when the order is already refunded",
    async (code) => {
      answer
        .mockResolvedValueOnce(refused(409, code))
        .mockResolvedValueOnce(order("refunded", "refunded"));

      await expect(refund()).resolves.toBeUndefined();
      expect(answer.mock.calls[1]![0]).toBe(
        `https://api.mercadopago.com/v1/orders/${orderId}`,
      );
    },
  );

  it.each([
    [409, "cannot_refund_order", "accredited"],
    [409, "cannot_refund_order", "partially_refunded"],
    [400, "an unlisted code", "accredited"],
  ])(
    "is refused by HTTP %i %s while the order is %s",
    async (status, code, detail) => {
      answer
        .mockResolvedValueOnce(refused(status, code))
        .mockResolvedValueOnce(order("processed", detail));

      await expect(refund()).rejects.toThrow(RefundRefusedError);
    },
  );

  it.each<[string, () => Promise<Response>]>([
    [
      "a timeout",
      async () => {
        throw new DOMException("Too slow", "TimeoutError");
      },
    ],
    ["HTTP 500", async () => refused(500, "internal_server_error")],
    ["HTTP 429", async () => refused(429, "too_many_requests")],
    ["HTTP 401", async () => refused(401, "invalid_credentials")],
    ["HTTP 403", async () => refused(403, "forbidden")],
  ])("isn't refused by %s", async (_case, reply) => {
    answer.mockImplementation(reply);

    const failure = await failureOf(refund());

    expect(failure).toBeInstanceOf(Error);
    expect(failure).not.toBeInstanceOf(RefundRefusedError);
  });

  it("isn't refused when the order can't be read", async () => {
    answer
      .mockResolvedValueOnce(refused(409, "cannot_refund_order"))
      .mockResolvedValueOnce(new Response(null, { status: 500 }));

    expect(await failureOf(refund())).not.toBeInstanceOf(RefundRefusedError);
  });

  it("isn't refused when an earlier request has no result yet", async () => {
    answer
      .mockResolvedValueOnce(refused(409, "idempotency_key_already_used"))
      .mockResolvedValueOnce(order("processed", "accredited"));

    expect(await failureOf(refund())).not.toBeInstanceOf(RefundRefusedError);
  });
});
