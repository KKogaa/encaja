import { beforeEach, describe, expect, it, vi } from "vitest";
import { lowestPrice, packsOnSale } from "./config";

const warn = vi.spyOn(console, "warn");

beforeEach(() => {
  warn.mockReset();
  const environment = {
    PAYMENT_PROVIDER: "fake",
    PAYMENT_NOTICE_SECRET: "only-for-these-tests",
    SELLER_NAME: "Vendedor de prueba",
    SELLER_RUC: "20000000001",
    SELLER_ADDRESS: "Calle Falsa 123",
    SELLER_EMAIL: "ventas@example.com",
  };
  for (const [name, value] of Object.entries(environment))
    vi.stubEnv(name, value);
});

describe("packsOnSale", () => {
  it("lists the configured packs, smallest first", () => {
    vi.stubEnv("CREDITS_PACKS", "25:3000,100:9000,10:1500");

    expect(packsOnSale()).toEqual([
      { credits: 10, priceInCentimos: 1500 },
      { credits: 25, priceInCentimos: 3000 },
      { credits: 100, priceInCentimos: 9000 },
    ]);
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["with a pack without price", "10:1500,25"],
    ["with a free pack", "10:1500,25:0"],
    ["with a pack of no credits", "0:1500"],
    ["with a price in soles", "10:15.00"],
    ["with an extra number in a pack", "10:1500:1"],
    ["with a trailing comma", "10:1500,"],
    ["with a repeated pack", "10:1500,10:1500"],
    ["with two prices for one size", "10:1500,10:1400"],
    ["with five packs", "1:100,2:200,3:300,4:400,5:500"],
  ])("sells nothing and logs it when the setting is %s", (_case, setting) => {
    vi.stubEnv("CREDITS_PACKS", setting);

    expect(packsOnSale()).toBeUndefined();
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining("CREDITS_PACKS is missing or invalid"),
    );
  });

  it("sells nothing without a seller", () => {
    vi.stubEnv("CREDITS_PACKS", "10:1500");
    vi.stubEnv("SELLER_NAME", "");

    expect(packsOnSale()).toBeUndefined();
    expect(lowestPrice()).toBeUndefined();
  });

  it("names the lowest price, whichever pack has it", () => {
    vi.stubEnv("CREDITS_PACKS", "10:1500,25:900");

    expect(lowestPrice()).toBe(900);
  });

  it("logs nothing while sales are off", () => {
    vi.stubEnv("PAYMENT_PROVIDER", "");

    expect(packsOnSale()).toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
  });
});
