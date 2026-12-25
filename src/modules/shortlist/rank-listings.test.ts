import { describe, expect, it } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Facts, Listing } from "@/modules/listings/schema";
import type { Needs } from "@/modules/needs/schema";
import { rankListings } from "./rank-listings";
import { shortlistSchema } from "./schema";

const districts = [
  { slug: "lince", name: "Lince" },
  { slug: "jesus-maria", name: "Jesús María" },
];
const rate = { date: "2026-12-21", solesPerDollar: 3.5 };
const needs: Needs = {
  budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince", "jesus-maria"], priority: "must" },
};

function soles(amount: number) {
  return { amount, currency: "PEN" as const };
}

function dollars(amount: number) {
  return { amount, currency: "USD" as const };
}

function home(facts: Partial<Facts> = {}): Listing {
  return {
    facts: {
      ...nothingStated,
      rent: soles(2000),
      maintenance: "included",
      areaM2: 60,
      bedrooms: 2,
      district: "Lince",
      ...facts,
    },
    providedByRenter: [],
    source: { kind: "pasted", permission: "none", url: null },
  };
}

function run(
  listings: Listing[],
  changes: Partial<Needs> = {},
  exchangeRate: typeof rate | null = rate,
) {
  const shortlist = rankListings({
    needs: { ...needs, ...changes },
    listings,
    districts,
    rate: exchangeRate,
  });
  expect(shortlistSchema.parse(shortlist)).toEqual(shortlist);
  return shortlist;
}

function matches(...args: Parameters<typeof run>) {
  const { result } = run(...args);
  return result.status === "ranked" ? result.matches : [];
}

function rents(...args: Parameters<typeof run>) {
  return matches(...args).map(({ listing }) => listing.facts.rent?.amount);
}

function outcomes(facts: Partial<Facts>, changes?: Partial<Needs>) {
  const [match] = matches([home(facts)], changes);
  return Object.fromEntries(
    match?.checks.map(({ need, outcome }) => [need, outcome]) ?? [],
  );
}

describe("filtering", () => {
  it("returns at most five homes", () => {
    expect(matches(Array.from({ length: 7 }, () => home()))).toHaveLength(5);
  });

  it.each([
    ["budget", { rent: soles(3001) }, {}],
    ["district", { district: "Surquillo" }, {}],
    ["bedrooms", { bedrooms: 0 }, { bedrooms: { min: 1, priority: "must" } }],
    ["area", { areaM2: 59.5 }, { areaM2: { min: 60, priority: "must" } }],
  ] satisfies [string, Partial<Facts>, Partial<Needs>][])(
    "excludes a home that breaks the %s",
    (_need, facts, changes) => {
      expect(
        rents([home(facts), home({ rent: soles(1500) })], changes),
      ).toEqual([1500]);
    },
  );

  it("keeps a home that only breaks a nice-to-have", () => {
    const bedrooms = { min: 3, priority: "nice" } as const;

    expect(outcomes({}, { bedrooms })).toMatchObject({ bedrooms: "broken" });
  });

  it("accepts a district written without accents", () => {
    expect(outcomes({ district: "jesus maria" })).toMatchObject({
      districts: "met",
    });
  });
});

describe("a must-have the listing answers", () => {
  it.each(["balcony", "parking", "petsAllowed", "furnished"] as const)(
    "leaves out a home that says no to %s and counts it",
    (feature) => {
      const wish = { [feature]: { priority: "must" as const } };
      const no = home({ [feature]: false });

      expect(outcomes({ [feature]: true }, wish)).toMatchObject({
        [feature]: "met",
      });
      expect(rents([no, home({ rent: soles(1500) })], wish)).toEqual([1500]);
      expect(run([no, no], wish).result).toMatchObject({
        status: "nothing_fits",
        need: feature,
        excluded: 2,
      });
    },
  );
});

describe("unknown must-haves", () => {
  it.each([
    ["districts", { district: null }, {}],
    [
      "bedrooms",
      { bedrooms: null },
      { bedrooms: { min: 1, priority: "must" } },
    ],
    ["areaM2", { areaM2: null }, { areaM2: { min: 40, priority: "must" } }],
    ["petsAllowed", {}, { petsAllowed: { priority: "must" } }],
    ["budget", { rent: null }, {}],
    ["budget", { rent: { amount: 900, currency: null } }, {}],
    ["budget", { maintenance: null }, {}],
  ] satisfies [string, Partial<Facts>, Partial<Needs>][])(
    "keeps the home and leaves %s to confirm",
    (need, facts, changes) => {
      expect(outcomes(facts, changes)).toMatchObject({ [need]: "unknown" });
    },
  );
});

describe("monthly cost", () => {
  function cost(facts: Partial<Facts>, exchangeRate?: typeof rate | null) {
    return matches([home(facts)], {}, exchangeRate)[0]?.cost;
  }

  it("adds rent and maintenance", () => {
    expect(cost({ maintenance: soles(250) })).toEqual({
      status: "complete",
      ...soles(2250),
    });
  });

  it("converts each price with the same rate", () => {
    const facts = { rent: dollars(700), maintenance: dollars(20) };

    expect(cost(facts)).toEqual({ status: "complete", ...soles(2520) });
    expect(run([home(facts)]).rate).toEqual(rate);
  });

  it("converts soles for a budget in dollars", () => {
    const budget = {
      maxMonthly: 1000,
      currency: "USD",
      priority: "must",
    } as const;

    expect(matches([home({ rent: soles(3500) })], { budget })[0]?.cost).toEqual(
      { status: "complete", ...dollars(1000) },
    );
  });

  it("does not exclude a home at the exact budget because of rounding", () => {
    const budget = { ...needs.budget, maxMonthly: 3481 };
    const exact = { date: "2026-12-21", solesPerDollar: 3.481 };

    expect(
      rents(
        [home({ rent: dollars(999.9), maintenance: soles(0.35) })],
        { budget },
        exact,
      ),
    ).toEqual([999.9]);
  });

  it.each([
    ["not stated", null],
    ["in an unstated currency", { amount: 200, currency: null }],
  ])("is incomplete when maintenance is %s", (_case, maintenance) => {
    expect(cost({ maintenance })).toEqual({
      status: "incomplete",
      ...soles(2000),
    });
  });

  it("excludes a home whose rent alone is over the budget", () => {
    expect(
      run([home({ rent: soles(3001), maintenance: null })]).result,
    ).toEqual({
      status: "nothing_fits",
      need: "budget",
      excluded: 1,
      total: 1,
    });
  });

  it("is unknown without a rate, and says so", () => {
    const abroad = home({ rent: dollars(9000) });

    expect(cost({ rent: dollars(9000) }, null)).toEqual({ status: "unknown" });
    expect(run([abroad], {}, null).rate).toBe("unavailable");
  });

  it("needs no rate when every price is in the budget's currency", () => {
    expect(run([home()], {}, null).rate).toBe("not_needed");
  });
});

describe("order", () => {
  it("puts confirmed homes before cheaper ones to confirm", () => {
    expect(
      rents([
        home({ rent: soles(1000), district: null }),
        home({ rent: soles(2000) }),
      ]),
    ).toEqual([2000, 1000]);
  });

  it("then the ones with more nice-to-haves, then the cheapest", () => {
    const bedrooms = { min: 2, priority: "nice" } as const;

    expect(
      rents(
        [
          home({ rent: soles(1000), bedrooms: 1 }),
          home({ rent: soles(1100), bedrooms: null }),
          home({ rent: soles(2200) }),
          home({ rent: dollars(600) }),
        ],
        { bedrooms },
      ),
    ).toEqual([600, 2200, 1100, 1000]);
  });

  it("does not let a missing maintenance make a home look cheaper", () => {
    const budget = { ...needs.budget, priority: "nice" } as const;

    expect(
      rents(
        [
          home({ rent: soles(3100), maintenance: null }),
          home({ rent: soles(3200) }),
        ],
        { budget },
      ),
    ).toEqual([3200, 3100]);
  });
});

describe("nothing fits", () => {
  it("names the must-have that excluded the most homes", () => {
    const listings = [
      home({ rent: soles(4000) }),
      home({ district: "Surquillo" }),
      home({ rent: soles(4000), district: "Surquillo" }),
      home({ district: "Barranco" }),
    ];

    expect(run(listings).result).toEqual({
      status: "nothing_fits",
      need: "districts",
      excluded: 3,
      total: 4,
    });
  });

  it("does not blame a must-have when there are no homes", () => {
    expect(run([]).result).toEqual({ status: "no_listings" });
  });
});
