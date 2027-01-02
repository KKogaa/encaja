// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { PurchaseNeeds } from "@/modules/needs/schema";
import { nothingStatedForSale } from "@/modules/listings/sale-listing";
import { rankSalesFor } from "./own-sales";

vi.mock("@/modules/extracto-homes/adverts", () => ({
  readHomeAdverts: async () =>
    ["uno", "dos"].map((name) => ({
      code: "s1",
      site: `${name}.example`,
      url: `https://${name}.example/${"aviso"}/1`,
      price: null,
    })),
}));
vi.mock("@/modules/extracto-homes/sales", () => ({
  getActiveExtractoSales: async () => ({
    homes: [
      {
        code: "s1",
        url: "https://uno.example/aviso/1",
        facts: {
          ...nothingStatedForSale,
          salePrice: { amount: 142000, currency: "USD" },
          district: "Lince",
        },
        coordinates: { latitude: -12.1, longitude: -77.03, approximate: false },
      },
    ],
    salesUnavailable: false,
    source: { name: "Inmobiliaria de Prueba" },
  }),
}));
vi.mock("@/modules/districts/data", () => ({
  listDistricts: async () => [{ slug: "lince", name: "Lince" }],
}));
vi.mock("@/modules/exchange-rate/data", () => ({
  latestExchangeRate: async () => null,
}));

const needs: PurchaseNeeds = {
  operation: "buy",
  budget: { maxTotal: 150000, currency: "USD", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};

describe("rankSalesFor", () => {
  it("keeps the position of a home for sale", async () => {
    const { sales } = await rankSalesFor(needs, "free", [], 5);

    expect(sales.result).toMatchObject({
      matches: [{ listing: { coordinates: { latitude: -12.1 } } }],
    });
  });

  it("lists every advert of a ranked home for sale", async () => {
    const { sales } = await rankSalesFor(needs, "free", [], 5);

    expect(sales.result).toMatchObject({
      matches: [
        {
          listing: {
            source: {
              adverts: [{ site: "uno.example" }, { site: "dos.example" }],
            },
          },
        },
      ],
    });
  });
});
