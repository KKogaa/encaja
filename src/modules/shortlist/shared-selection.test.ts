import { describe, expect, it } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Facts } from "@/modules/listings/schema";
import type { Needs } from "@/modules/needs/schema";
import { rankListings, selectSharedHomes } from "./rank-listings";
import type { SharedHome } from "./schema";

const districts = [
  { slug: "lince", name: "Lince" },
  { slug: "ate", name: "Ate" },
];
const rate = { date: "2026-12-21", solesPerDollar: 3.5 };

function home(id: string, facts: Partial<Facts>): SharedHome {
  return {
    id,
    facts: { ...nothingStated, ...facts },
    source: { url: null },
    sharedBy: "Inmobiliaria de Prueba",
  };
}

function varied(prefix: string, count: number): SharedHome[] {
  return Array.from({ length: count }, (_, n) =>
    home(`${prefix}${n}`, {
      rent:
        n % 11 ? { amount: 900 + ((n * 37) % 2600), currency: "PEN" } : null,
      maintenance: n % 7 ? "included" : null,
      district: n % 5 ? (n % 3 ? "Lince" : "Ate") : null,
      bedrooms: n % 4,
      balcony: n % 3 ? n % 2 === 0 : null,
    }),
  );
}

function needs(maxMonthly: number): Needs {
  return {
    budget: { maxMonthly, currency: "PEN", priority: "must" },
    districts: { slugs: ["lince"], priority: "must" },
    bedrooms: { min: 2, priority: "nice" },
    balcony: { priority: "nice" },
  };
}

const shared = varied("shared", 5000);
const own = varied("own", 6);

describe("selectSharedHomes", () => {
  it.each([3000, 1200, 500])(
    "gives the same result as ranking every home, with a budget of %i",
    (maxMonthly) => {
      const search = { needs: needs(maxMonthly), districts, rate };

      const { homes, leftOut } = selectSharedHomes({
        ...search,
        listings: shared,
      });

      expect(homes.length).toBeLessThanOrEqual(5);
      expect(
        rankListings({ ...search, listings: [...own, ...homes] }, leftOut),
      ).toEqual(rankListings({ ...search, listings: [...own, ...shared] }));
    },
  );

  it("keeps the exchange rate in sight when only a home left out needed it", () => {
    const search = { needs: needs(3000), districts, rate };
    const dollars = home("usd", {
      rent: { amount: 5000, currency: "USD" },
      district: "Lince",
    });

    const { homes, leftOut } = selectSharedHomes({
      ...search,
      listings: [dollars],
    });

    expect(homes).toEqual([]);
    expect(rankListings({ ...search, listings: [] }, leftOut)).toMatchObject({
      rate,
      result: { status: "nothing_fits", need: "budget", total: 1 },
    });
  });
});
