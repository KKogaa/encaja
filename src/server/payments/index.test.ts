// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { paymentProvider } from ".";

const order = {
  purchaseId: "purchase-1",
  amountInCentimos: 1000,
  currency: "PEN",
  returnUrl: "https://a.test/compras/purchase-1",
  payerEmail: "renter@example.com",
} as const;

const answer = vi.fn<typeof fetch>();

beforeEach(() => {
  answer.mockReset().mockImplementation(async () =>
    Response.json({
      id: "ORDTST0123456789",
      checkout_url: "https://www.mercadopago.com.pe/checkout/invented",
    }),
  );
  vi.stubGlobal("fetch", answer);
  vi.stubEnv("PAYMENT_PROVIDER", "mercadopago");
  vi.stubEnv("MERCADOPAGO_ACCESS_TOKEN", "invented-token");
  vi.stubEnv("MERCADOPAGO_WEBHOOK_SECRET", "invented-secret");
});

describe("choosing the payment provider", () => {
  it.each([
    ["MERCADOPAGO_ACCESS_TOKEN", undefined],
    ["MERCADOPAGO_ACCESS_TOKEN", " "],
    ["MERCADOPAGO_WEBHOOK_SECRET", undefined],
    ["MERCADOPAGO_WEBHOOK_SECRET", ""],
    ["PAYMENT_PROVIDER", undefined],
    ["PAYMENT_PROVIDER", "another"],
  ])("finds none with %s set to '%s'", (name, value) => {
    vi.stubEnv(name, value);

    expect(paymentProvider()).toBeUndefined();
  });

  it.each([
    ["development", undefined],
    ["production", "preview"],
  ])("accepts test orders in %s on %s", async (mode, vercel) => {
    vi.stubEnv("NODE_ENV", mode);
    vi.stubEnv("VERCEL_ENV", vercel);

    await expect(paymentProvider()?.startPurchase(order)).resolves.toBeTruthy();
  });

  it.each(["production", undefined])(
    "refuses test orders in a production build on %s",
    async (vercel) => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("VERCEL_ENV", vercel);

      await expect(paymentProvider()?.startPurchase(order)).rejects.toThrow(
        "test order",
      );
    },
  );

  it.each(["", "soon", "999", "15001"])(
    "waits the default time when the limit is '%s'",
    async (limit) => {
      const timeout = vi.spyOn(AbortSignal, "timeout");
      vi.stubEnv("MERCADOPAGO_TIMEOUT_MS", limit);

      await paymentProvider()?.startPurchase(order);

      expect(timeout).toHaveBeenCalledWith(8000);
    },
  );
});
