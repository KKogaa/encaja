// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/payments/notices/route";
import { getBalance } from "@/modules/credits/data";
import { fakeNotice, fakeProvider } from "@/server/payments/fake";
import type { Notice, Payment } from "@/server/payments/provider";
import { sign } from "@/server/payments/signature";
import { fakeDb } from "../../../tests/fake-db";
import { findOwnPurchase, listOwnPurchases, startPurchase } from "./data";
import { approveRefund } from "./refunds";

const fake = fakeDb();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ hasVerifiedEmail: async () => true }));

const secret = "only-for-these-tests";
const provider = fakeProvider(secret);
const pack = { credits: 10, priceInCentimos: 1000 };

const payment: Payment = {
  providerReference: "order",
  totalInCentimos: 1000,
  paidInCentimos: 1000,
  currency: "PEN",
};

function buy(providerReference = payment.providerReference) {
  const purchase = { ownerId: "renter", ...pack, providerReference };
  return fake.insert("purchase", purchase).id as string;
}

async function notify(
  purchaseId: string,
  status: "paid" | "failed",
  noticeId: string = crypto.randomUUID(),
  signedWith = secret,
  paid: Partial<Payment> = {},
) {
  const base = { noticeId, purchaseId };
  const notice: Notice =
    status === "paid"
      ? { ...base, status, payment: { ...payment, ...paid } }
      : { ...base, status };
  return (await POST(fakeNotice(signedWith, notice))).status;
}

beforeEach(() => {
  fake.reset();
  vi.stubEnv("PAYMENT_PROVIDER", "fake");
  vi.stubEnv("PAYMENT_NOTICE_SECRET", secret);
});

describe("starting a purchase", () => {
  it("opens the checkout and adds no credits", async () => {
    const url = await startPurchase("renter", pack, provider, "http://a.test");

    expect(url).toContain("/pago-de-prueba?compra=");
    expect(await getBalance("renter")).toBe(3);
  });

  it("calls the provider while no transaction is open", async () => {
    const open: boolean[] = [];
    const watched: typeof provider = {
      ...provider,
      startPurchase: async (input) => {
        open.push(fake.hasOpenTransaction());
        return provider.startPurchase(input);
      },
    };

    await startPurchase("renter", pack, watched, "http://a.test");

    expect(open).toEqual([false]);
    expect(fake.rows("purchase")).toMatchObject([
      { status: "pending", providerReference: expect.any(String) },
    ]);
  });

  it("passes the buyer's email on without storing it", async () => {
    const emails: (string | undefined)[] = [];
    const watched: typeof provider = {
      ...provider,
      startPurchase: async (input) => {
        emails.push(input.payerEmail);
        return provider.startPurchase(input);
      },
    };
    const email = "renter@example.com";

    await startPurchase("renter", pack, watched, "http://a.test", {
      payerEmail: email,
    });

    expect(emails).toEqual([email]);
    expect(JSON.stringify(fake.rows("purchase"))).not.toContain(email);
  });

  it("marks the purchase failed when the provider can't start it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = {
      ...provider,
      startPurchase: async () => {
        throw new Error("down");
      },
    };

    const url = await startPurchase("renter", pack, broken, "http://a.test");

    expect(url).toBeUndefined();
    expect(await listOwnPurchases("renter")).toMatchObject([
      { status: "failed" },
    ]);
  });
});

describe("payment notices", () => {
  it("add the credits once, however many arrive", async () => {
    const id = buy();

    await notify(id, "paid", "one");
    await notify(id, "paid", "one");
    await notify(id, "paid", "two");

    expect(await getBalance("renter")).toBe(13);
  });

  it("are processed once when the same id names two purchases", async () => {
    const first = buy();
    const second = buy();

    expect(await notify(first, "paid", "one")).toBe(200);
    expect(await notify(second, "paid", "one")).toBe(200);

    expect(await getBalance("renter")).toBe(13);
    expect(await findOwnPurchase("renter", second)).toMatchObject({
      status: "pending",
    });
  });

  it("add nothing for a failure, until it is paid", async () => {
    const id = buy();

    await notify(id, "failed");
    expect(await getBalance("renter")).toBe(3);
    await notify(id, "paid");
    await notify(id, "failed");

    expect(await getBalance("renter")).toBe(13);
    expect(await findOwnPurchase("renter", id)).toMatchObject({
      status: "paid",
    });
  });

  it("are refused when the provider didn't sign them", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const id = buy();

    const status = await notify(id, "paid", "one", "another-secret-value");

    expect(status).toBeGreaterThanOrEqual(400);
    expect(await getBalance("renter")).toBe(3);
  });

  it("add nothing for an unknown purchase", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(await notify("gone", "paid")).toBe(200);
    expect(fake.rows("creditEntry")).toEqual([]);
  });
});

describe("a payment that doesn't match its purchase", () => {
  it.each<[string, Partial<Payment>]>([
    ["order", { providerReference: "another" }],
    ["currency", { currency: "USD" }],
    ["total", { totalInCentimos: 2000 }],
    ["paid", { paidInCentimos: 999 }],
  ])(
    "adds nothing when the %s is wrong, until it is right",
    async (check, wrong) => {
      const logged = vi.spyOn(console, "error").mockImplementation(() => {});
      const id = buy();

      expect(await notify(id, "paid", "one", secret, wrong)).toBe(200);

      expect(await getBalance("renter")).toBe(3);
      expect(fake.rows("paymentNotice")).toEqual([]);
      expect(logged).toHaveBeenCalledWith(expect.any(String), "one", id, {
        wrong: [check],
      });

      await notify(id, "paid", "one");

      expect(await getBalance("renter")).toBe(13);
    },
  );
});

describe("notices from Mercado Pago", () => {
  const orderId = "ORDTST01ABCDEFGHJKMNPQRSTVWXYZ";
  const webhookSecret = "invented-webhook-secret";
  const answer = vi.fn<typeof fetch>();

  function send() {
    const text = `id:${orderId.toLowerCase()};request-id:request-1;ts:1;`;
    const v1 = sign(webhookSecret, text).toString("hex");
    const url = `http://a.test/api/payments/notices?data.id=${orderId}&type=order`;
    const headers = {
      "x-request-id": "request-1",
      "x-signature": `ts=1,v1=${v1}`,
    };
    return POST(new Request(url, { method: "POST", headers }));
  }

  function order(purchaseId: string, status: string, detail: string) {
    return Response.json({
      id: orderId,
      external_reference: purchaseId,
      status,
      status_detail: detail,
      total_amount: "10.00",
      total_paid_amount: status === "processed" ? "10.00" : "0.00",
      currency: "PEN",
    });
  }

  beforeEach(() => {
    answer.mockReset();
    vi.stubGlobal("fetch", answer);
    vi.stubEnv("PAYMENT_PROVIDER", "mercadopago");
    vi.stubEnv("MERCADOPAGO_ACCESS_TOKEN", "invented-token");
    vi.stubEnv("MERCADOPAGO_WEBHOOK_SECRET", webhookSecret);
  });

  it("add the credits once when the order is paid", async () => {
    const id = buy(orderId);
    answer.mockImplementation(async () => order(id, "processed", "accredited"));

    expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(200);

    expect(await getBalance("renter")).toBe(13);
  });

  it("remove the credits once when an approved refund is done", async () => {
    const id = buy(orderId);
    answer.mockImplementation(async () => order(id, "processed", "accredited"));
    await send();
    await approveRefund(id, provider);
    answer.mockImplementation(async () => order(id, "refunded", "refunded"));

    expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(200);

    expect(await getBalance("renter")).toBe(3);
    expect(await findOwnPurchase("renter", id)).toMatchObject({
      status: "refund_completed",
    });
  });

  it("change nothing while the order is open", async () => {
    const id = buy(orderId);
    answer.mockResolvedValue(order(id, "processing", "in_review"));

    expect((await send()).status).toBe(200);

    expect(await getBalance("renter")).toBe(3);
    expect(await findOwnPurchase("renter", id)).toMatchObject({
      status: "pending",
    });
  });

  it("fail when the order can't be read, so that they are sent again", async () => {
    buy(orderId);
    answer.mockRejectedValue(new TypeError("fetch failed"));

    await expect(send()).rejects.toThrow("didn't answer");
  });
});

describe("a Mercado Pago purchase", () => {
  const order = "ORD0123456789ABCDEF";
  const hour = 60 * 60 * 1000;

  it.each<[string, string, number, string]>([
    ["pending while its order lasts", order, 23, "pending"],
    ["not completed once its order expired", order, 25, "failed"],
    ["pending when it isn't from Mercado Pago", "order", 25, "pending"],
  ])("shows %s", async (_shown, providerReference, hoursAgo, status) => {
    const id = buy(providerReference);
    Object.assign(fake.rows("purchase")[0]!, {
      createdAt: new Date(Date.now() - hoursAgo * hour),
    });

    expect((await findOwnPurchase("renter", id))?.status).toBe(status);
  });

  it("still adds the credits of a late payment and keeps its method", async () => {
    const id = buy(order);
    Object.assign(fake.rows("purchase")[0]!, {
      createdAt: new Date(Date.now() - 25 * hour),
    });

    await notify(id, "paid", "late", secret, {
      providerReference: order,
      method: "yape",
    });

    expect(await getBalance("renter")).toBe(13);
    expect(await findOwnPurchase("renter", id)).toMatchObject({
      status: "paid",
      site: "Mercado Pago",
      method: "yape",
    });
  });
});

it("hides a purchase from another account", async () => {
  const id = buy();

  expect(await findOwnPurchase("other", id)).toBeNull();
  expect(await listOwnPurchases("other")).toEqual([]);
});
