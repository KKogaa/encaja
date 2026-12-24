// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "../../../tests/fake-db";
import { buyPackAction } from "./actions";

const fake = fakeDb();
const user = vi.fn(async () => ({ id: "renter" }));
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ requireUser: () => user() }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ origin: "http://a.test" }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect ${url}`);
  },
}));

function buy(priceInCentimos = 1000) {
  const form = new FormData();
  form.set("credits", "10");
  form.set("priceInCentimos", String(priceInCentimos));
  return buyPackAction(undefined, form);
}

beforeEach(() => {
  fake.reset();
  const environment = {
    PAYMENT_PROVIDER: "fake",
    PAYMENT_NOTICE_SECRET: "only-for-these-tests",
    CREDITS_PACK_SIZE: "10",
    CREDITS_PACK_PRICE_CENTIMOS: "1000",
    SELLER_NAME: "Vendedor de prueba",
    SELLER_RUC: "20000000001",
    SELLER_ADDRESS: "Calle Falsa 123",
    SELLER_EMAIL: "ventas@example.com",
  };
  for (const [name, value] of Object.entries(environment))
    vi.stubEnv(name, value);
});

describe("buying a pack", () => {
  it("opens the checkout for the price shown", async () => {
    await expect(buy()).rejects.toThrow("redirect http://a.test/");
    expect(fake.rows("purchase")).toMatchObject([
      { ownerId: "renter", credits: 10, priceInCentimos: 1000 },
    ]);
  });

  it("stops when the price changed after it was shown", async () => {
    expect(await buy(900)).toBe("price_changed");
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

  it("denies a signed-out request", async () => {
    user.mockRejectedValueOnce(new Error("Authentication required"));

    await expect(buy()).rejects.toThrow("Authentication");
    expect(fake.rows("purchase")).toEqual([]);
  });
});
