import { describe, expect, it } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Facts } from "@/modules/listings/schema";
import type { Needs } from "@/modules/needs/schema";
import { rankListings, selectSharedHomes } from "./rank-listings";
import { maxListed } from "./schema";
import { shortlistSchema, type SharedHome } from "./schema";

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

      expect(homes.length).toBeLessThanOrEqual(maxListed);
      expect(
        rankListings(
          { ...search, listings: [...own, ...homes] },
          leftOut,
          maxListed,
        ),
      ).toEqual(
        rankListings(
          { ...search, listings: [...own, ...shared] },
          undefined,
          maxListed,
        ),
      );
    },
  );

  it("keeps the order of homes with and without room for their maintenance", () => {
    const rent = (amount: number) => ({ amount, currency: "PEN" as const });
    const listings = [
      home("known", { rent: rent(2400), maintenance: "included" }),
      home("tight", { rent: rent(2300) }),
      home("roomy", { rent: rent(1500) }),
    ].map((option) => ({
      ...option,
      facts: { ...option.facts, district: "Lince" },
    }));
    const search = { needs: needs(3000), districts, rate };

    const { homes, leftOut } = selectSharedHomes({ ...search, listings });
    const shortlist = rankListings({ ...search, listings: homes }, leftOut);

    expect(shortlist).toEqual(rankListings({ ...search, listings }));
    expect(shortlistSchema.parse(shortlist)).toEqual(shortlist);
    expect(shortlist.result).toMatchObject({
      matches: [
        { listing: { id: "roomy" }, assumedCost: 2250 },
        { listing: { id: "known" } },
        { listing: { id: "tight" } },
      ],
    });
  });

  it("leaves out rooms without counting them in a whole-home search", () => {
    const rent = { amount: 900, currency: "PEN" as const };
    const facts = { rent, maintenance: "included", district: "Lince" } as const;
    const search = { needs: needs(3000), districts, rate };
    const listings = [
      home("room", { ...facts, homeKind: "private_room" }),
      home("whole", { ...facts, homeKind: "whole_home" }),
    ];

    const { homes, leftOut } = selectSharedHomes({ ...search, listings });

    expect(homes.map(({ id }) => id)).toEqual(["whole"]);
    expect(leftOut.total).toBe(0);
  });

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
