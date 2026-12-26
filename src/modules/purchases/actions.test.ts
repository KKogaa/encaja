// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "../../../tests/fake-db";
import { buyPackAction, purchaseStatusAction } from "./actions";

const fake = fakeDb();
const user = vi.fn(async () => ({ id: "renter" }));
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
const email = vi.fn(async (): Promise<string | undefined> => undefined);
vi.mock("@/server/auth", () => ({
  requireUser: () => user(),
  verifiedEmail: () => email(),
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ origin: "http://a.test" }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect ${url}`);
  },
}));

function buy(pack = "10:1000", volver?: string) {
  const form = new FormData();
  form.set("pack", pack);
  if (volver !== undefined) form.set("volver", volver);
  return buyPackAction(undefined, form);
}

beforeEach(() => {
  fake.reset();
  const environment = {
    PAYMENT_PROVIDER: "fake",
    PAYMENT_NOTICE_SECRET: "only-for-these-tests",
    CREDITS_PACKS: "10:1000,25:2000",
    SELLER_NAME: "Vendedor de prueba",
    SELLER_RUC: "20000000001",
    SELLER_ADDRESS: "Calle Falsa 123",
    SELLER_EMAIL: "ventas@example.com",
  };
  for (const [name, value] of Object.entries(environment))
    vi.stubEnv(name, value);
});

describe("buying a pack", () => {
  it.each([
    ["10:1000", { credits: 10, priceInCentimos: 1000 }],
    ["25:2000", { credits: 25, priceInCentimos: 2000 }],
  ])("opens the checkout for the chosen pack, %s", async (chosen, pack) => {
    await expect(buy(chosen)).rejects.toThrow("redirect http://a.test/");
    expect(fake.rows("purchase")).toMatchObject([
      { ownerId: "renter", ...pack },
    ]);
  });

  it.each([
    ["the price changed after it was shown", "25:1900"],
    ["the size changed after it was shown", "20:2000"],
    ["the credits and price are from different packs", "25:1000"],
  ])("starts nothing when %s", async (_case, shown) => {
    expect(await buy(shown)).toBe("price_changed");
    expect(fake.rows("purchase")).toEqual([]);
  });

  it.each([
    ["SELLER_RUC", ""],
    ["NODE_ENV", "production"],
  ])("sells nothing with %s set to '%s'", async (name, value) => {
    vi.stubEnv(name, value);

    expect(await buy()).toBe("not_for_sale");
    expect(fake.rows("purchase")).toEqual([]);
  });

  describe("with Mercado Pago", () => {
    const answer = vi.fn<typeof fetch>();

    beforeEach(() => {
      answer.mockReset();
      vi.stubGlobal("fetch", answer);
      vi.stubEnv("PAYMENT_PROVIDER", "mercadopago");
      vi.stubEnv("MERCADOPAGO_ACCESS_TOKEN", "invented-token");
      vi.stubEnv("MERCADOPAGO_WEBHOOK_SECRET", "invented-secret");
    });

    it("sends the buyer to its checkout with their verified email", async () => {
      email.mockResolvedValueOnce("renter@example.com");
      const checkout = "https://www.mercadopago.com.pe/checkout/invented";
      answer.mockResolvedValueOnce(
        Response.json({ id: "ORDTST0123456789", checkout_url: checkout }),
      );

      await expect(buy("25:2000")).rejects.toThrow(`redirect ${checkout}`);

      const [purchase] = fake.rows("purchase");
      const sent = JSON.parse(String(answer.mock.calls[0]?.[1]?.body));
      expect(sent).toMatchObject({
        total_amount: "20.00",
        external_reference: purchase?.id,
        payer: { email: "renter@example.com" },
      });
    });

    it("starts nothing without a verified email", async () => {
      expect(await buy()).toBe("no_email");
      expect(fake.rows("purchase")).toEqual([]);
      expect(answer).not.toHaveBeenCalled();
    });

    it.each(["MERCADOPAGO_ACCESS_TOKEN", "MERCADOPAGO_WEBHOOK_SECRET"])(
      "sells nothing without %s",
      async (name) => {
        vi.stubEnv(name, "");

        expect(await buy()).toBe("not_for_sale");
        expect(fake.rows("purchase")).toEqual([]);
      },
    );
  });

  it.each(["/opciones", "/comparar", "/alertas", "/cuenta"])(
    "keeps %s with the purchase",
    async (volver) => {
      await expect(buy("10:1000", volver)).rejects.toThrow("redirect");
      expect(fake.rows("purchase")).toMatchObject([{ returnPath: volver }]);
    },
  );

  it.each([
    "https://example.com/opciones",
    "//example.com",
    "/opciones/../terminos",
    "/terminos",
    "javascript:alert(1)",
    "",
  ])("drops the return path '%s'", async (volver) => {
    await expect(buy("10:1000", volver)).rejects.toThrow("redirect");
    expect(fake.rows("purchase")[0]?.returnPath).toBeUndefined();
  });

  it("denies a signed-out request", async () => {
    user.mockRejectedValueOnce(new Error("Authentication required"));

    await expect(buy()).rejects.toThrow("Authentication");
    expect(fake.rows("purchase")).toEqual([]);
  });
});

describe("purchaseStatusAction", () => {
  it("reads the renter's own purchase only", async () => {
    const pack = { credits: 10, priceInCentimos: 1000 };
    const own = fake.insert("purchase", { ownerId: "renter", ...pack });
    const other = fake.insert("purchase", { ownerId: "other", ...pack });

    expect(await purchaseStatusAction(own.id as string)).toBe("pending");
    expect(await purchaseStatusAction(other.id as string)).toBeUndefined();
  });
});
