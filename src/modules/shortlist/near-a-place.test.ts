import { describe, expect, it } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Facts, Listing } from "@/modules/listings/schema";
import type { Near, Needs } from "@/modules/needs/schema";
import { compareRows } from "@/modules/comparison/compare-rows";
import { findAlternatives } from "./alternatives";
import { applyRequest } from "./apply-request";
import {
  rankListings,
  selectSharedHomes,
  type SharedSelection,
} from "./rank-listings";
import { orderExplanationFor, rankReasons } from "./rank-reason";
import { requestFor } from "./request-for";
import { fewMatchesText, noMatchText } from "./result-text";
import {
  shortlistSchema,
  type HomeDistance,
  type Match,
  type SharedHome,
} from "./schema";

const districts = [
  { slug: "lince", name: "Lince" },
  { slug: "san-isidro", name: "San Isidro" },
];
const near: Near = {
  place: "parque-inventado",
  name: "el Parque Inventado",
  maxMeters: 1_000,
  priority: "must",
};
const needs: Needs = {
  budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
  near,
};

function home(
  name: string,
  distance?: Partial<HomeDistance>,
  facts: Partial<Facts> = {},
): SharedHome {
  return {
    id: `test-agency/${name}`,
    facts: {
      ...nothingStated,
      rent: { amount: 2000, currency: "PEN" },
      maintenance: "included",
      district: "San Isidro",
      ...facts,
    },
    source: { url: null },
    sharedBy: "Inmobiliaria de Prueba",
    ...(distance && {
      distance: {
        place: near.place,
        meters: 0,
        kind: "measured",
        ...distance,
      },
    }),
  };
}

const pasted: Listing = {
  facts: home("pasted", undefined, { district: null }).facts,
  providedByRenter: [],
  source: { kind: "pasted", permission: "none", url: null },
};

function rent(amount: number): Partial<Facts> {
  return { rent: { amount, currency: "PEN" } };
}

function rank(
  listings: Match["listing"][],
  changes: Partial<Needs> = {},
  leftOut?: SharedSelection["leftOut"],
) {
  const shortlist = rankListings(
    { needs: { ...needs, ...changes }, listings, districts, rate: null },
    leftOut,
  );
  expect(shortlistSchema.parse(shortlist)).toEqual(shortlist);
  return shortlist;
}

function matches(...args: Parameters<typeof rank>): Match[] {
  const { result } = rank(...args);
  return result.status === "ranked" ? result.matches : [];
}

function names(...args: Parameters<typeof rank>) {
  return matches(...args).map(({ listing }) =>
    listing.sharedBy === undefined ? "pasted" : listing.id.split("/")[1],
  );
}

const nice = { near: { ...near, priority: "nice" } } satisfies Partial<Needs>;

describe("how far a home is, in words", () => {
  it.each([
    [0, "A menos de 100 m del Parque Inventado"],
    [99, "A menos de 100 m del Parque Inventado"],
    [600, "A unos 600 m del Parque Inventado"],
    [649, "A unos 600 m del Parque Inventado"],
    [999, "A unos 1 km del Parque Inventado"],
    [1_000, "A unos 1 km del Parque Inventado"],
  ])("says %i m when it is near", (meters, text) => {
    const [match] = matches([home("a", { meters })]);

    expect(match?.explanation.reasons).toContainEqual({
      need: "near",
      priority: "must",
      text,
    });
  });

  it.each([
    [
      { meters: 1_001 },
      "A unos 1.1 km del Parque Inventado (pediste hasta 1 km)",
    ],
    [
      { meters: 1_400 },
      "A unos 1.4 km del Parque Inventado (pediste hasta 1 km)",
    ],
    [
      { meters: 2_350, kind: "at_least" },
      "Está a más de 2.3 km del Parque Inventado (pediste hasta 1 km)",
    ],
  ] satisfies [Partial<HomeDistance>, string][])(
    "says %j and the limit when it is farther",
    (distance, text) => {
      const [match] = matches([home("a", distance)], nice);

      expect(match?.explanation.tradeoffs).toEqual([
        { need: "near", priority: "nice", text },
      ]);
    },
  );

  it("says 1.4 km without the limit when the limit allows it", () => {
    const [match] = matches([home("a", { meters: 1_400 })], {
      near: { ...near, name: "Av. Inventada", maxMeters: 2_000 },
    });

    expect(match?.explanation.reasons.map(({ text }) => text)).toContain(
      "A unos 1.4 km de Av. Inventada",
    );
  });

  it("says when it is inside the place", () => {
    const [match] = matches([home("a", { kind: "inside" })]);

    expect(match?.explanation.reasons.map(({ text }) => text)).toContain(
      "Está en el Parque Inventado",
    );
  });

  it.each([
    ["no position", home("a")],
    ["only its district", home("a", { meters: 300, kind: "at_least" })],
    ["a distance from another place", home("a", { place: "otro", meters: 10 })],
  ])("never says it is near with %s", (_case, listing) => {
    const [match] = matches([listing]);

    expect(match?.explanation.unknowns).toEqual([
      {
        need: "near",
        priority: "must",
        text: "Cercanía (obligatorio): ubicación exacta no indicada",
      },
    ]);
    expect(match?.explanation.reasons.map(({ need }) => need)).not.toContain(
      "near",
    );
  });

  it("fits the longest name a place may have", () => {
    const name = "P".repeat(120);

    expect(
      matches([home("a", { meters: 4_400 })], {
        near: { ...near, name, priority: "nice" },
      }),
    ).toHaveLength(1);
  });
});

describe("the order of a search near a place", () => {
  it("puts confirmed homes first, by stretches of 500 m and then by cost", () => {
    const listings = [
      home("unplaced-cheap", undefined, rent(900)),
      home("far-stretch", { meters: 500 }, rent(1000)),
      home("near-dear", { meters: 10 }, rent(2400)),
      home("near-cheap", { meters: 499 }, rent(1900)),
      home("too-far", { meters: 1_001 }, rent(800)),
    ];

    expect(names(listings)).toEqual([
      "near-cheap",
      "near-dear",
      "far-stretch",
      "unplaced-cheap",
    ]);
  });

  it("keeps unplaced homes below near ones that miss another must", () => {
    const listings = [
      home("unplaced", undefined, { parking: true }),
      home("near", { meters: 10 }, { parking: null }),
      home("near-with-two-missing", { meters: 10 }, { maintenance: null }),
    ];

    expect(names(listings, { parking: { priority: "must" } })).toEqual([
      "near",
      "near-with-two-missing",
      "unplaced",
    ]);
  });

  it("only orders by distance when the place is a wish", () => {
    const listings = [
      home("far", { meters: 3_000 }, rent(900)),
      home("unplaced", undefined, rent(1000)),
      home("near", { meters: 10 }, rent(2400)),
    ];

    expect(names(listings, nice)).toEqual(["near", "unplaced", "far"]);
  });

  it("says why each home is where it is", () => {
    const listings = [
      home("dear", { meters: 10 }, rent(2400)),
      home("cheap", { meters: 20 }, rent(2000)),
      home("farther", { meters: 700 }, rent(1000)),
      home("unplaced", undefined, rent(900)),
    ];

    expect(rankReasons(matches(listings))).toEqual([
      "Cumple todo lo que pediste y es de los más cercanos.",
      "Cumple todo lo que pediste. Cuesta S/ 400 más que el 1.º.",
      "Cumple todo lo que pediste, pero queda más lejos que el 1.º.",
      "Va al final: falta confirmar si queda cerca del lugar que pediste.",
    ]);
  });

  it("explains the order for a must and for a wish", () => {
    expect(orderExplanationFor(undefined, near)).toMatch(
      /^Primero, los que sabemos que quedan cerca\. .* de 500 en 500 m, /,
    );
    expect(orderExplanationFor("room", nice.near)).toMatch(
      /^Primero, los que tienen menos de lo obligatorio por confirmar\. .* de 500 en 500 m, /,
    );
  });
});

describe("the homes that a place leaves out", () => {
  it("counts confirmed and unconfirmed homes, also those not shown", () => {
    const listings = [
      ...Array.from({ length: 60 }, (_, index) =>
        home(`near-${index}`, { meters: 10 }),
      ),
      ...Array.from({ length: 70 }, (_, index) => home(`unplaced-${index}`)),
      home("too-far", { meters: 1_500 }),
      home("beyond", { meters: 2_000, kind: "at_least" }),
      home("nowhere", undefined, { district: null }),
    ];
    const { homes, leftOut } = selectSharedHomes({
      needs,
      listings,
      districts,
      rate: null,
    });

    expect(leftOut.excluded.near).toBe(3);
    expect(homes.length + leftOut.total).toBe(listings.length);
    expect(rank(homes, {}, leftOut).near).toEqual({
      confirmed: 60,
      unconfirmed: 70,
    });
  });

  it("names the place as the reason when everything is farther", () => {
    expect(rank([home("a", { meters: 1_500 })]).result).toEqual({
      status: "nothing_fits",
      need: "near",
      excluded: 1,
      total: 1,
    });
  });

  it("never leaves out a pasted home, nor calls it near", () => {
    const shortlist = rank([pasted]);

    expect(shortlist.result.status).toBe("ranked");
    expect(shortlist.near).toEqual({ confirmed: 0, unconfirmed: 1 });
  });

  it("applies the district and the place together", () => {
    const listings = [
      home("both", { meters: 10 }),
      home("other-district", { meters: 10 }, { district: "Lince" }),
      home("too-far", { meters: 1_500 }),
    ];

    expect(
      names(listings, {
        districts: { slugs: ["san-isidro"], priority: "must" },
      }),
    ).toEqual(["both"]);
  });
});

describe("what to try when nothing is near", () => {
  const search = {
    needs: {
      ...needs,
      districts: { slugs: ["san-isidro"], priority: "must" },
    } satisfies Needs,
    districts,
    rate: null,
  };

  it("offers other districts only for homes confirmed near", () => {
    const listings = [
      home("near", { meters: 10 }, { district: "Lince" }),
      home("unplaced", undefined, { district: "Lince" }),
    ];

    expect(findAlternatives({ ...search, listings }).districts).toEqual([
      { slug: "lince", homes: 1 },
    ]);
  });

  it("says when the district lies beyond the distance", () => {
    const alternatives = findAlternatives({
      ...search,
      listings: [],
      outOfReach: true,
    });

    expect(noMatchText(search.needs, alternatives, districts)).toBe(
      "Todo lo que hay en San Isidro queda a más de 1 km del Parque Inventado. Prueba sin elegir distrito.",
    );
  });

  it("names the place in the results line", () => {
    expect(noMatchText(needs, { districts: [] }, districts)).toBe(
      "Ningún aviso encaja cerca del Parque Inventado hasta S/ 2,500.",
    );
    expect(fewMatchesText(1, search.needs, districts)).toContain(
      "en San Isidro cerca del Parque Inventado.",
    );
  });
});

describe("the paid request of a search near a place", () => {
  const paid = requestFor(needs);

  it.each([
    [{ place: "otra-plaza" }],
    [{ maxMeters: 600 }],
    [{ priority: "nice" }],
  ] satisfies [Partial<Near>][])("changes with %j", (change) => {
    expect(requestFor({ ...needs, near: { ...near, ...change } })).not.toBe(
      paid,
    );
  });

  it("stays the same when the place is renamed", () => {
    expect(
      requestFor({ ...needs, near: { ...near, name: "Parque Nuevo" } }),
    ).toBe(paid);
  });
});

describe("a search near a place in the other screens", () => {
  it("compares how far each home is", () => {
    const homes = matches([home("a", { meters: 600 }), home("b")]);
    const { rows, same } = compareRows(needs, homes);
    const all = [...rows, ...same];
    const row = all.find(({ label }) => label === "Cerca de (obligatorio)");

    expect(row?.cells.map(({ value }) => value)).toEqual([
      "A unos 600 m",
      "no indicado",
    ]);
    expect(all.map(({ label }) => label)).not.toContain("Distrito");
  });

  it("keeps the place when another need changes", () => {
    const { needs: next } = applyRequest(
      { ...needs, districts: { slugs: ["lince"], priority: "must" } },
      {
        homeKind: null,
        near: [],
        other: [],
        changes: [
          {
            need: "districts",
            action: "remove",
            value: null,
            currency: null,
            priority: null,
            districts: ["Lince"],
          },
        ],
      },
      districts,
      0.1,
    );

    expect(next.near).toEqual(near);
    expect(next.districts).toBeUndefined();
  });
});
