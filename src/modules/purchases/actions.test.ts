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

function buy(pack = "10:1000") {
  const form = new FormData();
  form.set("pack", pack);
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

  it("denies a signed-out request", async () => {
    user.mockRejectedValueOnce(new Error("Authentication required"));

    await expect(buy()).rejects.toThrow("Authentication");
    expect(fake.rows("purchase")).toEqual([]);
  });
});
