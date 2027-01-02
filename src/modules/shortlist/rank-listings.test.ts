import { describe, expect, it } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Facts, Listing } from "@/modules/listings/schema";
import { features } from "@/modules/needs/labels";
import type { Needs } from "@/modules/needs/schema";
import { rankListings } from "./rank-listings";
import { shortlistSchema, type SharedHome } from "./schema";

const districts = [
  { slug: "lince", name: "Lince" },
  { slug: "jesus-maria", name: "Jesús María" },
];
const rate = { date: "2026-12-21", solesPerDollar: 3.5 };
const needs = {
  budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince", "jesus-maria"], priority: "must" },
} satisfies Needs;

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

describe("a home with no known district", () => {
  const shared = (facts: Partial<Facts>): SharedHome => ({
    id: "test-agency/A",
    facts: home(facts).facts,
    source: { url: null },
    sharedBy: "Inmobiliaria de Prueba",
  });

  it.each([
    ["whole home", {}, {}],
    ["room", { homeKind: "private_room" }, { homeKind: "room" }],
  ] satisfies [string, Partial<Facts>, Partial<Needs>][])(
    "is not a match when it is a shared %s",
    (_kind, facts, changes) => {
      const listings = [shared({ ...facts, district: null })];

      expect(
        rankListings({
          needs: { ...needs, ...changes },
          listings,
          districts,
          rate,
        }).result,
      ).toEqual({
        status: "nothing_fits",
        need: "districts",
        excluded: 1,
        total: 1,
      });
    },
  );

  it("stays to be confirmed when the renter pasted it", () => {
    expect(outcomes({ district: null })).toMatchObject({
      districts: "unknown",
    });
  });

  it("is a match when the district is only a wish", () => {
    const { result } = rankListings({
      needs: {
        ...needs,
        districts: { ...needs.districts, priority: "nice" },
      },
      listings: [shared({ district: null })],
      districts,
      rate,
    });

    expect(result.status).toBe("ranked");
  });

  it("is not how an uncovered district counts, which is another one", () => {
    expect(matches([home({ district: "Chilca" })])).toEqual([]);
  });
});

describe("filtering", () => {
  it("returns at most five homes", () => {
    expect(matches(Array.from({ length: 7 }, () => home()))).toHaveLength(5);
  });

  it("returns up to the limit asked for, the first five unchanged", () => {
    const listings = [
      ...Array.from({ length: 25 }, (_, n) =>
        home({ rent: soles(2900 - n * 10) }),
      ),
      home({ rent: soles(3500) }),
    ];
    const search = { needs, listings, districts, rate };
    const longer = rankListings(search, undefined, 20);
    expect(shortlistSchema.parse(longer)).toEqual(longer);
    if (longer.result.status !== "ranked") throw new Error("Not ranked");

    const listed = longer.result.matches.map(
      ({ listing }) => listing.facts.rent?.amount,
    );
    expect(listed).toEqual(Array.from({ length: 20 }, (_, n) => 2660 + n * 10));
    expect(listed.slice(0, 5)).toEqual(rents(listings));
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
  it.each(features)(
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

describe("a home that only misses its maintenance", () => {
  const budget = {
    maxMonthly: 3500,
    currency: "PEN",
    priority: "must",
  } as const;
  const known = home({ rent: soles(3500) });

  function unstated(rent: Facts["rent"], facts: Partial<Facts> = {}) {
    return home({ rent, maintenance: null, ...facts });
  }

  it("keeps its place when its rent is well under the maximum", () => {
    const search = {
      budget,
      bedrooms: { min: 2, priority: "must" },
      balcony: { priority: "nice" },
    } as const;
    const ranked = matches(
      [
        home({ rent: soles(1750) }),
        home({ rent: soles(1750), district: "Jesús María" }),
        unstated(soles(2000), { balcony: true }),
      ],
      search,
    );

    expect(ranked.map(({ listing }) => listing.facts.rent?.amount)).toEqual([
      2000, 1750, 1750,
    ]);
    expect(ranked[0]).toMatchObject({
      cost: { status: "incomplete", ...soles(2000) },
      explanation: { unknowns: [{ need: "budget" }] },
    });
    expect(ranked[0]?.checks).toContainEqual({
      need: "budget",
      priority: "must",
      outcome: "unknown",
    });
  });

  it.each([
    ["more room than the margin", 2624, [2624, 3500]],
    ["exactly the margin", 2625, [2625, 3500]],
    ["less room than the margin", 2626, [3500, 2626]],
  ])("with %s", (_case, rent, order) => {
    expect(rents([unstated(soles(rent)), known], { budget })).toEqual(order);
  });

  it("goes between known totals as if its maintenance used the margin", () => {
    expect(
      rents(
        [
          home({ rent: soles(2900) }),
          unstated(soles(2000)),
          home({ rent: soles(2800) }),
        ],
        { budget },
      ),
    ).toEqual([2800, 2000, 2900]);
  });

  it("converts its rent before measuring the room", () => {
    expect(
      rents([unstated(dollars(751)), unstated(dollars(750)), known], {
        budget,
      }),
    ).toEqual([750, 3500, 751]);
  });

  it.each([
    ["no stated rent", unstated(null)],
    ["a rent that can't be converted", unstated(dollars(500))],
    [
      "a stated maintenance that can't be converted",
      home({ rent: soles(1000), maintenance: dollars(50) }),
    ],
  ])("gets no benefit with %s", (_case, listing) => {
    expect(rents([listing, known], { budget }, null)).toEqual([
      3500,
      listing.facts.rent?.amount,
    ]);
  });

  it("still counts another must-have to confirm", () => {
    const petsAllowed = { priority: "must" } as const;

    expect(
      rents(
        [
          unstated(soles(1000)),
          home({ rent: soles(3400), petsAllowed: true }),
          unstated(soles(1100), { petsAllowed: true }),
        ],
        { budget, petsAllowed },
      ),
    ).toEqual([1100, 3400, 1000]);
  });

  it("is left out when its rent alone is over the maximum", () => {
    expect(rents([known, unstated(soles(3501))], { budget })).toEqual([3500]);
  });

  it("counts the budget as a wish met when it is a nice-to-have", () => {
    expect(
      rents([home({ rent: soles(3600) }), unstated(soles(2000)), known], {
        budget: { ...budget, priority: "nice" },
      }),
    ).toEqual([2000, 3500, 3600]);
  });
});

describe("what is rented", () => {
  const room = home({
    homeKind: "private_room",
    rent: soles(500),
    bedrooms: null,
  });
  const whole = home({ homeKind: "whole_home", rent: soles(1000) });

  it.each([
    ["a whole home", undefined, [1000]],
    ["a room", "room", [500]],
    ["either", "either", [500, 1000]],
  ] as const)("ranks only %s when that is asked for", (_, homeKind, order) => {
    expect(rents([whole, room], { homeKind })).toEqual(order);
  });

  it.each([
    ["whole_home", [undefined, "either"]],
    ["private_room", ["room", "either"]],
    ["shared_room", ["room", "either"]],
    ["shared_unclear", ["room", "either"]],
    [null, [undefined, "either"]],
  ] as const)("shows %s only in its searches", (homeKind, searches) => {
    const shown = ([undefined, "room", "either"] as const).filter(
      (asked) => rents([home({ homeKind })], { homeKind: asked }).length > 0,
    );

    expect(shown).toEqual(searches);
  });

  it("counts only the kind asked for when nothing fits", () => {
    const dear = { rent: soles(9000) };
    const listings = [
      home({ ...dear, homeKind: "private_room" }),
      home({ ...dear, homeKind: "whole_home" }),
      home(dear),
    ];

    expect(run(listings).result).toMatchObject({ excluded: 2, total: 2 });
    expect(run(listings, { homeKind: "room" }).result).toMatchObject({
      excluded: 1,
      total: 1,
    });
    expect(run([whole], { homeKind: "room" }).result).toEqual({
      status: "no_listings",
    });
  });

  it("checks a room's own area, and never its bedrooms", () => {
    const wishes = {
      homeKind: "room",
      areaM2: { min: 10, priority: "must" },
      bedrooms: { min: 1, priority: "must" },
    } as const;
    const facts = { homeKind: "private_room", bedrooms: null } as const;

    expect(outcomes({ ...facts, areaM2: 12 }, wishes)).toEqual({
      budget: "met",
      districts: "met",
      areaM2: "met",
    });
    expect(outcomes({ ...facts, areaM2: null }, wishes)).toMatchObject({
      areaM2: "unknown",
    });
  });

  it.each(["must", "nice"] as const)(
    "doesn't place a room below an equal home for what it can't state (%s)",
    (priority) => {
      const wishes = {
        homeKind: "either",
        areaM2: { min: 50, priority },
        bedrooms: { min: 2, priority },
      } as const;
      const bare = home({
        homeKind: "private_room",
        rent: soles(2900),
        maintenance: null,
        areaM2: null,
        bedrooms: null,
      });
      const equal = home({ homeKind: "whole_home", rent: soles(2950) });

      const ranked = matches([equal, bare], wishes);

      expect(ranked.map(({ listing }) => listing.facts.homeKind)).toEqual([
        "private_room",
        "whole_home",
      ]);
      expect(ranked[0]?.cost).toEqual({
        status: "incomplete",
        ...soles(2900),
      });
    },
  );

  it("still asks a whole home for its bedrooms when either will do", () => {
    const bedrooms = { min: 3, priority: "must" } as const;

    expect(rents([whole, room], { homeKind: "either", bedrooms })).toEqual([
      500,
    ]);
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

describe("coordinates", () => {
  it("change no order, cost, check or explanation", () => {
    const shared = (id: string, rent: number): SharedHome => ({
      id,
      facts: home({ rent: soles(rent) }).facts,
      source: { url: null },
      sharedBy: "Extracto",
    });
    const coordinates = {
      latitude: -12.000001,
      longitude: -77.000002,
      approximate: false,
    };
    const homes = [shared("a", 2100), shared("b", 2000)];
    const located = [{ ...homes[0]!, coordinates }, homes[1]!];
    const ranked = (listings: SharedHome[]) =>
      rankListings({ needs, listings, districts, rate }).result;

    const plain = ranked(homes);
    if (plain.status !== "ranked") throw new Error(plain.status);

    expect(ranked(located)).toEqual({
      ...plain,
      matches: plain.matches.map((match) =>
        "id" in match.listing && match.listing.id === "a"
          ? { ...match, listing: { ...match.listing, coordinates } }
          : match,
      ),
    });
  });
});
