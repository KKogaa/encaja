import { describe, expect, it } from "vitest";
import type { ExchangeRate } from "@/modules/exchange-rate/schema";
import type { SaleFacts } from "@/modules/listings/sale-facts";
import { compareSaleRows } from "@/modules/comparison/compare-sale-rows";
import type { PurchaseNeeds } from "@/modules/needs/schema";
import { matchConfig } from "./match-config";
import {
  computePricePerM2,
  isSaleUnconfirmed,
  rankSales,
  saleTotalPrice,
} from "./rank-sales";
import {
  saleShortlistSchema,
  type SaleExplanation,
  type SaleHome,
} from "./sale-schema";

const districts = [
  { slug: "lince", name: "Lince" },
  { slug: "santiago-de-surco", name: "Santiago de Surco" },
];
const rate: ExchangeRate = { date: "2026-12-21", solesPerDollar: 3.5 };
const now = new Date("2026-12-26T12:00:00Z");
const dayMs = 24 * 60 * 60 * 1000;

const baseNeeds: PurchaseNeeds = {
  operation: "buy",
  budget: { maxTotal: 200000, currency: "USD", priority: "must" },
  districts: { slugs: ["lince", "santiago-de-surco"], priority: "must" },
};

const baseFacts: SaleFacts = {
  propertyType: "apartment",
  salePrice: { amount: 180000, currency: "USD" },
  maintenance: { amount: 350, currency: "PEN" },
  areaM2: 90,
  builtAreaM2: 80,
  ageYears: 5,
  saleCondition: "resale",
  bedrooms: 3,
  district: "Lince",
  balcony: true,
  parking: true,
  petsAllowed: true,
  furnished: false,
  address: "Av. Inventada 123",
};

function sale(
  id: string,
  facts: Partial<SaleFacts> = {},
  extra: Partial<Omit<SaleHome, "id" | "facts">> = {},
): SaleHome {
  return {
    id,
    facts: { ...baseFacts, ...facts },
    source: { url: null },
    sharedBy: "Extracto",
    lastSeenAt: new Date(now.getTime() - dayMs),
    ...extra,
  };
}

function run(
  listings: SaleHome[],
  changes: Partial<PurchaseNeeds> = {},
  exchangeRate: ExchangeRate | null = rate,
) {
  const result = rankSales({
    needs: { ...baseNeeds, ...changes },
    listings,
    districts,
    rate: exchangeRate,
    now,
  });
  expect(saleShortlistSchema.parse(result)).toEqual(result);
  return result;
}

function allExplanationStrings(explanation: SaleExplanation): string[] {
  return [
    ...explanation.reasons.map(({ text }) => text),
    ...explanation.tradeoffs.map(({ text }) => text),
    ...explanation.unknowns.map(({ text }) => text),
    explanation.pricePerM2Text,
    ...(explanation.maintenanceText ? [explanation.maintenanceText] : []),
  ];
}

describe("a longer list of sales", () => {
  it("returns up to the limit asked for, the first five unchanged", () => {
    const listings = [
      ...Array.from({ length: 25 }, (_, n) =>
        sale(`home-${n}`, {
          salePrice: { amount: 140000 - n * 100, currency: "USD" },
        }),
      ),
      sale("over", { salePrice: { amount: 900000, currency: "USD" } }),
    ];
    const ids = ({ result }: ReturnType<typeof run>) =>
      result.status === "ranked"
        ? result.matches.map(({ listing }) => listing.id)
        : [];
    const longer = rankSales({
      needs: baseNeeds,
      listings,
      districts,
      rate,
      now,
      limit: 20,
    });

    expect(saleShortlistSchema.parse(longer)).toEqual(longer);
    expect(ids(longer)).toEqual(
      Array.from({ length: 20 }, (_, n) => `home-${24 - n}`),
    );
    expect(ids(longer).slice(0, 5)).toEqual(ids(run(listings)));
  });
});

describe("sale total price and budget check", () => {
  it("checks same-currency sale price against maxTotal without adding maintenance", () => {
    const shortlist = run([sale("a")], {}, null);

    expect(shortlist.rate).toBe("not_needed");
    expect(shortlist.result.status).toBe("ranked");
    if (shortlist.result.status !== "ranked") return;
    const [match] = shortlist.result.matches;
    expect(match?.totalPrice).toEqual({
      status: "known",
      amount: 180000,
      currency: "USD",
    });
    expect(match?.checks.find(({ need }) => need === "budget")?.outcome).toBe(
      "met",
    );
  });

  it("converts USD and PEN using the Banco Central rate", () => {
    const inSoles = run(
      [sale("a", { salePrice: { amount: 100000, currency: "USD" } })],
      { budget: { maxTotal: 400000, currency: "PEN", priority: "must" } },
      rate,
    );
    expect(inSoles.rate).toEqual(rate);
    expect(inSoles.result.status).toBe("ranked");
    if (inSoles.result.status === "ranked") {
      expect(inSoles.result.matches[0]?.totalPrice).toEqual({
        status: "known",
        amount: 350000,
        currency: "PEN",
      });
    }

    const inDollars = run(
      [sale("b", { salePrice: { amount: 700000, currency: "PEN" } })],
      { budget: { maxTotal: 200000, currency: "USD", priority: "must" } },
      rate,
    );
    expect(inDollars.rate).toEqual(rate);
    expect(inDollars.result.status).toBe("ranked");
    if (inDollars.result.status === "ranked") {
      expect(inDollars.result.matches[0]?.totalPrice).toEqual({
        status: "known",
        amount: 200000,
        currency: "USD",
      });
    }
  });

  it("marks the price check unknown when the exchange rate is unavailable", () => {
    const shortlist = run(
      [sale("a", { salePrice: { amount: 700000, currency: "PEN" } })],
      {},
      null,
    );

    expect(shortlist.rate).toBe("unavailable");
    expect(shortlist.result.status).toBe("ranked");
    if (shortlist.result.status !== "ranked") return;
    const [match] = shortlist.result.matches;
    expect(match?.totalPrice).toEqual({ status: "unknown" });
    expect(match?.checks.find(({ need }) => need === "budget")?.outcome).toBe(
      "unknown",
    );
    expect(match?.explanation.unknowns).toEqual([
      {
        need: "budget",
        priority: "must",
        text: "Presupuesto (obligatorio): falta el tipo de cambio",
      },
    ]);
    expect(match?.pricePerM2).toEqual({
      status: "unknown",
      reason: "missing_price",
    });
  });

  it.each([
    [null, "precio de venta no indicado"],
    [
      { amount: 180000, currency: null },
      "moneda del precio de venta no indicada",
    ],
  ])("explains missing sale price %j cleanly", (salePrice, expected) => {
    const shortlist = run([sale("a", { salePrice })]);
    expect(shortlist.result.status).toBe("ranked");
    if (shortlist.result.status !== "ranked") return;
    expect(shortlist.result.matches[0]?.explanation.unknowns[0]?.text).toBe(
      `Presupuesto (obligatorio): ${expected}`,
    );
  });

  it("excludes homes over the maximum total price", () => {
    const shortlist = run([
      sale("over", { salePrice: { amount: 210000, currency: "USD" } }),
    ]);

    expect(shortlist.result).toEqual({
      status: "nothing_fits",
      need: "budget",
      excluded: 1,
      total: 1,
    });
  });
});

describe("price per m² and maintenance", () => {
  it("uses total area when present and states it", () => {
    const totalPrice = saleTotalPrice(baseFacts, "USD", rate);
    const result = computePricePerM2(totalPrice, baseFacts);

    expect(result).toEqual({
      status: "known",
      amount: 2000,
      currency: "USD",
      areaKind: "total",
      areaM2: 90,
    });

    const shortlist = run([sale("a")]);
    expect(shortlist.result.status).toBe("ranked");
    if (shortlist.result.status !== "ranked") return;
    expect(shortlist.result.matches[0]?.explanation.pricePerM2Text).toBe(
      "US$ 2,000 por m² (área total: 90 m²)",
    );
  });

  it("falls back to built area when total area is missing and states it", () => {
    const shortlist = run([
      sale("a", {
        salePrice: { amount: 185000, currency: "USD" },
        areaM2: null,
        builtAreaM2: 80,
      }),
    ]);

    expect(shortlist.result.status).toBe("ranked");
    if (shortlist.result.status !== "ranked") return;
    const [match] = shortlist.result.matches;
    expect(match?.pricePerM2).toEqual({
      status: "known",
      amount: 2312.5,
      currency: "USD",
      areaKind: "built",
      areaM2: 80,
    });
    expect(match?.explanation.pricePerM2Text).toBe(
      "US$ 2,313 por m² (área construida: 80 m²)",
    );
  });

  it("marks price per m² unknown when neither area is stated", () => {
    const shortlist = run([sale("a", { areaM2: null, builtAreaM2: null })]);

    expect(shortlist.result.status).toBe("ranked");
    if (shortlist.result.status !== "ranked") return;
    const [match] = shortlist.result.matches;
    expect(match?.pricePerM2).toEqual({
      status: "unknown",
      reason: "missing_area",
    });
    expect(match?.explanation.pricePerM2Text).toBe(
      "Precio por m²: no indicado (falta el área)",
    );
  });

  it("shows monthly maintenance apart and never adds it to sale price", () => {
    const shortlist = run([
      sale("with-fee", {
        salePrice: { amount: 180000, currency: "USD" },
        maintenance: { amount: 450, currency: "PEN" },
      }),
      sale("included", {
        salePrice: { amount: 181000, currency: "USD" },
        maintenance: "included",
      }),
      sale("none", {
        salePrice: { amount: 182000, currency: "USD" },
        maintenance: null,
      }),
    ]);

    expect(shortlist.result.status).toBe("ranked");
    if (shortlist.result.status !== "ranked") return;
    const [withFee, included, none] = shortlist.result.matches;
    expect(withFee?.totalPrice).toEqual({
      status: "known",
      amount: 180000,
      currency: "USD",
    });
    expect(withFee?.explanation.maintenanceText).toBe(
      "Mantenimiento mensual aparte: S/ 450",
    );
    expect(included?.explanation.maintenanceText).toBe(
      "Mantenimiento: incluido",
    );
    expect(none?.explanation.maintenanceText).toBeNull();
  });

  it("never says 'al mes' or mentions rent in any sale explanation string", () => {
    const cases: SaleHome[] = [
      sale("met"),
      sale("missing-price", { salePrice: null }),
      sale("missing-area", { areaM2: null, builtAreaM2: null }),
      sale("over", { salePrice: { amount: 220000, currency: "USD" } }),
      sale("foreign-no-rate", {
        salePrice: { amount: 600000, currency: "PEN" },
      }),
    ];
    const shortlist = run(
      cases,
      {
        budget: { ...baseNeeds.budget, priority: "nice" },
        bedrooms: { min: 2, priority: "nice" },
        areaM2: { min: 80, priority: "nice" },
        balcony: { priority: "nice" },
        parking: { priority: "nice" },
        petsAllowed: { priority: "nice" },
        furnished: { priority: "nice" },
      },
      null,
    );

    expect(shortlist.result.status).toBe("ranked");
    if (shortlist.result.status !== "ranked") return;
    const sentences = shortlist.result.matches.flatMap(({ explanation }) =>
      allExplanationStrings(explanation),
    );
    for (const sentence of sentences) {
      expect(sentence.toLowerCase()).not.toContain("al mes");
      expect(sentence.toLowerCase()).not.toContain("alquil");
    }
  });
});

describe("unconfirmed-age limit for sales", () => {
  it("keeps a separate limit from rentals fitting twice-weekly collection", () => {
    expect(matchConfig.unconfirmedAfterDays).toBe(2);
    expect(matchConfig.saleUnconfirmedAfterDays).toBeGreaterThan(3);
    expect(matchConfig.saleUnconfirmedAfterDays).toBe(5);
  });

  it("does not mark a sale home unseen for 3 days as unconfirmed", () => {
    const threeDaysAgo = new Date(now.getTime() - 3 * dayMs);
    const fourDaysAgo = new Date(now.getTime() - 4 * dayMs);
    const fiveDaysAgo = new Date(now.getTime() - 5 * dayMs);
    const sixDaysAgo = new Date(now.getTime() - 6 * dayMs);

    expect(isSaleUnconfirmed(threeDaysAgo, now)).toBe(false);
    expect(isSaleUnconfirmed(fourDaysAgo, now)).toBe(false);
    expect(isSaleUnconfirmed(fiveDaysAgo, now)).toBe(false);
    expect(isSaleUnconfirmed(sixDaysAgo, now)).toBe(true);
    expect(isSaleUnconfirmed(undefined, now)).toBe(false);

    const shortlist = run([
      sale(
        "three-days",
        { salePrice: { amount: 170000, currency: "USD" } },
        { lastSeenAt: threeDaysAgo },
      ),
      sale(
        "six-days",
        { salePrice: { amount: 175000, currency: "USD" } },
        { lastSeenAt: sixDaysAgo },
      ),
    ]);
    expect(shortlist.result.status).toBe("ranked");
    if (shortlist.result.status !== "ranked") return;
    const [fresh, stale] = shortlist.result.matches;
    expect(fresh?.unconfirmed).toBe(false);
    expect(stale?.unconfirmed).toBe(true);
  });
});

describe("district normalization and ordering", () => {
  it("normalizes aliased districts via officialNamer without mutating input", () => {
    const input = sale("surco", { district: "Surco" });
    const shortlist = run([input], {
      districts: { slugs: ["santiago-de-surco"], priority: "must" },
    });

    expect(shortlist.result.status).toBe("ranked");
    if (shortlist.result.status !== "ranked") return;
    expect(shortlist.result.matches[0]?.listing.facts.district).toBe(
      "Santiago de Surco",
    );
    expect(input.facts.district).toBe("Surco");
  });

  it("excludes shared homes with unknown district when districts is must", () => {
    const shortlist = run([sale("unplaced", { district: null })]);

    expect(shortlist.result).toEqual({
      status: "nothing_fits",
      need: "districts",
      excluded: 1,
      total: 1,
    });
  });

  it("keeps a non-shared sale home with unknown district to be confirmed", () => {
    const shortlist = run([
      sale("pasted", { district: null }, { sharedBy: undefined }),
    ]);

    expect(shortlist.result.status).toBe("ranked");
    if (shortlist.result.status !== "ranked") return;
    expect(shortlist.result.matches[0]?.checks).toContainEqual({
      need: "districts",
      priority: "must",
      outcome: "unknown",
    });
  });

  it("keeps price per m² positive for tiny prices over large areas", () => {
    const shortlist = run([
      sale("tiny", {
        salePrice: { amount: 1, currency: "USD" },
        areaM2: 1000,
      }),
    ]);

    expect(shortlist.result.status).toBe("ranked");
    if (shortlist.result.status !== "ranked") return;
    expect(shortlist.result.matches[0]?.pricePerM2).toMatchObject({
      status: "known",
      amount: 0.001,
    });
  });

  it.each([
    [200000, "reasons", "Cuesta justo tu máximo"],
    [200000.3, "tradeoffs", "Cuesta un poco más que tu máximo"],
    [210000, "tradeoffs", "Cuesta US$ 10,000 más que tu máximo"],
  ] as const)(
    "explains sale price %s against maxTotal",
    (amount, kind, text) => {
      const shortlist = run(
        [sale("p", { salePrice: { amount, currency: "USD" } })],
        { budget: { ...baseNeeds.budget, priority: "nice" } },
      );

      expect(shortlist.result.status).toBe("ranked");
      if (shortlist.result.status !== "ranked") return;
      expect(
        shortlist.result.matches[0]?.explanation[kind].map((c) => c.text),
      ).toContain(text);
    },
  );

  it("handles single district, 1-bedroom singular, and currency-less maintenance", () => {
    const shortlist = run(
      [
        sale("single", {
          bedrooms: 1,
          maintenance: { amount: 350, currency: null },
        }),
      ],
      {
        districts: { slugs: ["lince"], priority: "must" },
        bedrooms: { min: 1, priority: "nice" },
      },
    );

    expect(shortlist.result.status).toBe("ranked");
    if (shortlist.result.status !== "ranked") return;
    const explanation = shortlist.result.matches[0]!.explanation;
    expect(explanation.reasons.map(({ text }) => text)).toEqual([
      "Cuesta US$ 20,000 menos que tu máximo",
      "Está en el distrito que pediste",
      "Tiene 1 dormitorio (pediste 1 o más)",
    ]);
    expect(explanation.maintenanceText).toBe(
      "Mantenimiento mensual aparte: 350 (moneda no indicada)",
    );
  });

  it("orders by must unknowns, wishes met, wishes broken, known price, then cheapest", () => {
    const shortlist = run(
      [
        sale("unknown-price", { salePrice: null }),
        sale("dear", {
          salePrice: { amount: 195000, currency: "USD" },
          balcony: true,
        }),
        sale("no-balcony", {
          salePrice: { amount: 150000, currency: "USD" },
          balcony: false,
        }),
        sale("best", {
          salePrice: { amount: 170000, currency: "USD" },
          balcony: true,
        }),
      ],
      { balcony: { priority: "nice" } },
    );

    expect(shortlist.result.status).toBe("ranked");
    if (shortlist.result.status !== "ranked") return;
    expect(shortlist.result.matches.map(({ listing }) => listing.id)).toEqual([
      "best",
      "dear",
      "no-balcony",
      "unknown-price",
    ]);
  });

  it("returns no_listings when given no homes", () => {
    expect(run([])).toEqual({
      rate: "not_needed",
      result: { status: "no_listings" },
    });
  });

  it("explains budget, bedrooms, area kind, and features in Spanish", () => {
    const shortlist = run(
      [sale("a", { areaM2: null, builtAreaM2: 80, bedrooms: 0 })],
      {
        budget: { ...baseNeeds.budget, priority: "nice" },
        bedrooms: { min: 1, priority: "nice" },
        areaM2: { min: 70, priority: "nice" },
        balcony: { priority: "nice" },
        furnished: { priority: "nice" },
      },
    );

    expect(shortlist.result.status).toBe("ranked");
    if (shortlist.result.status !== "ranked") return;
    const explanation = shortlist.result.matches[0]!.explanation;
    expect(explanation.reasons.map(({ text }) => text)).toEqual([
      "Cuesta US$ 20,000 menos que tu máximo",
      "Está en uno de los distritos que pediste",
      "Tiene 80 m² de área construida (pediste 70 o más)",
      "Tiene balcón",
    ]);
    expect(explanation.tradeoffs.map(({ text }) => text)).toEqual([
      "Es monoambiente (pediste 1 o más)",
      "No está amoblado",
    ]);
  });
});

describe("coordinates of a sale", () => {
  it("change no order, price, check or explanation", () => {
    const coordinates = {
      latitude: -12.000001,
      longitude: -77.000002,
      approximate: false,
    };
    const homes = [
      sale("a", { salePrice: { amount: 190000, currency: "USD" } }),
      sale("b"),
    ];
    const ranked = (listings: SaleHome[]) => {
      const { result } = run(listings);
      if (result.status !== "ranked") throw new Error(result.status);
      return result.matches;
    };
    const plain = ranked(homes);
    const located = ranked([{ ...homes[0]!, coordinates }, homes[1]!]);

    expect(located).toEqual(
      plain.map((match) =>
        match.listing.id === "a"
          ? { ...match, listing: { ...match.listing, coordinates } }
          : match,
      ),
    );
  });
});

describe("sales in a search near a place", () => {
  const near = {
    place: "parque-inventado",
    name: "el Parque Inventado",
    maxMeters: 1_000,
    priority: "must",
  } as const;

  it("never says that a sale is near", () => {
    const { result } = run([sale("a")], { near });
    if (result.status !== "ranked") throw new Error(result.status);
    const [match] = result.matches;

    expect(match?.checks).toContainEqual({
      need: "near",
      priority: "must",
      outcome: "unknown",
    });
    expect(match?.explanation.unknowns).toContainEqual({
      need: "near",
      priority: "must",
      text: "Cercanía (obligatorio): todavía no la calculamos en casas en venta",
    });
  });

  it("compares sales without a distance", () => {
    const { result } = run([sale("a"), sale("b")], { near });
    if (result.status !== "ranked") throw new Error(result.status);
    const { rows } = compareSaleRows({ ...baseNeeds, near }, result.matches);

    expect(
      rows
        .find(({ label }) => label === "Cerca de (obligatorio)")
        ?.cells.map(({ value }) => value),
    ).toEqual(["no indicado", "no indicado"]);
  });
});
