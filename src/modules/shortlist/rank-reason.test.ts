import { describe, expect, it } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Facts, Listing } from "@/modules/listings/schema";
import type { Needs } from "@/modules/needs/schema";
import { rankListings } from "./rank-listings";
import { orderExplanation, rankReasons } from "./rank-reason";

const districts = [
  { slug: "lince", name: "Lince" },
  { slug: "jesus-maria", name: "Jesús María" },
];
const must = { priority: "must" } as const;
const nice = { priority: "nice" } as const;
const base: Needs = {
  budget: { maxMonthly: 3000, currency: "PEN", ...must },
  districts: { slugs: ["lince"], ...must },
};
const optional: Needs = {
  budget: { ...base.budget, ...nice },
  districts: { ...base.districts, ...nice },
};

function soles(amount: number) {
  return { amount, currency: "PEN" as const };
}

function home(rent: number, facts: Partial<Facts> = {}): Listing {
  return {
    facts: {
      ...nothingStated,
      rent: soles(rent),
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

function rank(needs: Needs, listings: Listing[]) {
  const { result } = rankListings({ needs, listings, districts, rate: null });
  if (result.status !== "ranked") throw new Error(result.status);
  const reasons = rankReasons(result.matches);
  return {
    rents: result.matches.map(({ listing }) => listing.facts.rent?.amount),
    texts: reasons.map(({ text }) => text),
    waits: reasons.map(({ waits }) => waits),
  };
}

function texts(needs: Partial<Needs>, listings: Listing[]) {
  return rank({ ...base, ...needs }, listings).texts;
}

describe("homes that meet everything", () => {
  it("names the only one", () => {
    expect(
      texts({ balcony: nice }, [
        home(1800, { balcony: true }),
        home(1500, { balcony: false }),
      ])[0],
    ).toBe("Es el único de la lista que cumple todo lo que pediste.");
  });

  it("names the cheapest and says how much more the others cost", () => {
    expect(texts({}, [home(2100), home(1800), home(2500)])).toEqual([
      "Cumple todo lo que pediste y es el más barato de los que lo cumplen.",
      "Cumple todo lo que pediste. Cuesta S/ 300 más que el 1.º.",
      "Cumple todo lo que pediste. Cuesta S/ 700 más que el 1.º.",
    ]);
  });

  it("doesn't call a tied home the cheapest, comparing costs as shown", () => {
    expect(texts({}, [home(1800.4), home(1800), home(1900)])).toEqual([
      "Cumple todo lo que pediste. Ninguno de los que lo cumplen cuesta menos.",
      "Cumple todo lo que pediste. Cuesta lo mismo que el 1.º.",
      "Cumple todo lo que pediste. Cuesta S/ 100 más que el 1.º.",
    ]);
  });
});

describe("wishes", () => {
  it.each([
    [{ balcony: false }, "Cumple lo obligatorio, pero no tiene balcón."],
    [{}, "Cumple lo obligatorio. Falta saber si tiene balcón."],
  ] satisfies [Partial<Facts>, string][])(
    "says a wish is not met or not stated",
    (facts, text) => {
      expect(texts({ balcony: nice }, [home(1800, facts)])).toEqual([text]);
    },
  );

  it("says both when one is not met and another not stated", () => {
    expect(
      texts({ balcony: nice, furnished: nice }, [
        home(1800, { balcony: false }),
      ]),
    ).toEqual([
      "Cumple lo obligatorio, pero no tiene balcón. Falta saber si está amoblado.",
    ]);
  });

  it("joins several and compares the cost with the first one like it", () => {
    const facts = {
      parking: false,
      petsAllowed: false,
      areaM2: null,
      bedrooms: null,
    };
    const wishes = {
      parking: nice,
      petsAllowed: nice,
      areaM2: { min: 50, ...nice },
      bedrooms: { min: 2, ...nice },
    };
    const text =
      "Cumple lo obligatorio, pero no tiene estacionamiento y no acepta mascotas. Falta saber cuántos dormitorios tiene y cuántos m² tiene.";

    expect(
      texts(wishes, [
        home(1500, facts),
        home(1700, facts),
        home(2900, { parking: true, petsAllowed: true }),
      ]).slice(1),
    ).toEqual([text, `${text} Cuesta S/ 200 más que el 2.º.`]);
  });

  it("names a smaller home, fewer bedrooms and another district", () => {
    expect(
      texts(
        {
          districts: { slugs: ["jesus-maria"], ...nice },
          areaM2: { min: 80, ...nice },
          bedrooms: { min: 3, ...nice },
        },
        [home(1800)],
      ),
    ).toEqual([
      "Cumple lo obligatorio, pero está fuera de los distritos que pediste, tiene menos dormitorios de los que pediste y tiene menos área de la que pediste.",
    ]);
  });
});

describe("must-haves to confirm", () => {
  it("puts it last only when the home before has less to confirm", () => {
    const needs = { ...base, petsAllowed: must };

    expect(
      rank(needs, [home(1500), home(1800, { petsAllowed: true })]),
    ).toEqual({
      rents: [1800, 1500],
      texts: [
        "Es el único de la lista que cumple todo lo que pediste.",
        "Va al final: falta confirmar si acepta mascotas.",
      ],
      waits: [false, true],
    });
    expect(rank(needs, [home(1500), home(1800)])).toEqual({
      rents: [1500, 1800],
      texts: [
        "Falta confirmar si acepta mascotas.",
        "Falta confirmar si acepta mascotas. Cuesta S/ 300 más que el 1.º.",
      ],
      waits: [true, true],
    });
  });

  it("adds the wishes that are not stated", () => {
    expect(
      texts({ petsAllowed: must, parking: must, balcony: nice }, [home(1800)]),
    ).toEqual([
      "Falta confirmar si tiene estacionamiento y si acepta mascotas. También falta saber si tiene balcón.",
    ]);
  });

  it.each([
    [{ maintenance: null }, "mantenimiento no indicado"],
    [{ rent: null }, "alquiler no indicado"],
    [{ rent: { amount: 500, currency: "USD" } }, "falta el tipo de cambio"],
  ] satisfies [Partial<Facts>, string][])(
    "says what is missing from the monthly cost",
    (facts, missing) => {
      expect(texts({}, [home(1500, facts), home(1800)])[1]).toBe(
        `Va al final: falta confirmar cuánto cuesta al mes (${missing}).`,
      );
    },
  );

  it("asks for the district when the listing doesn't state it", () => {
    expect(texts({}, [home(1800, { district: null })])).toEqual([
      "Falta confirmar en qué distrito está.",
    ]);
  });
});

describe("needs without must-haves", () => {
  it.each([
    [{}, "Cumple parte de lo que pediste, pero no tiene balcón."],
    [
      { rent: soles(3100), district: "Surquillo" },
      "Cuesta más que tu máximo, está fuera de los distritos que pediste y no tiene balcón.",
    ],
    [
      { rent: soles(3100), maintenance: null, district: null },
      "Cuesta más que tu máximo (mantenimiento no indicado) y no tiene balcón. Falta saber en qué distrito está.",
    ],
  ] satisfies [Partial<Facts>, string][])(
    "doesn't mention them",
    (facts, text) => {
      const needs = { ...optional, balcony: nice };
      expect(
        rank(needs, [home(1800, { balcony: false, ...facts })]).texts,
      ).toEqual([text]);
    },
  );

  it("starts with what is not stated when nothing is met or broken", () => {
    const facts = { rent: null, district: null };
    expect(rank(optional, [home(1800, facts)]).texts).toEqual([
      "Falta saber cuánto cuesta al mes (alquiler no indicado) y en qué distrito está.",
    ]);
  });
});

describe("the order explanation", () => {
  const [confirmed, wishes, cheapest] = orderExplanation.split(/(?<=\.) /);

  it("puts homes with nothing to confirm first, though dearer and with fewer wishes", () => {
    expect(confirmed).toBe(
      "Primero, los que cumplen todo lo obligatorio sin nada por confirmar.",
    );
    expect(
      rank({ ...base, petsAllowed: must, balcony: nice }, [
        home(1500, { balcony: true }),
        home(2900, { petsAllowed: true, balcony: false }),
      ]),
    ).toMatchObject({
      rents: [2900, 1500],
      texts: [
        "Cumple lo obligatorio, pero no tiene balcón.",
        "Va al final: falta confirmar si acepta mascotas.",
      ],
    });
  });

  it("then homes that meet more wishes, though dearer and with more not met", () => {
    expect(wishes).toBe("Después, los que cumplen más de lo deseable.");
    expect(
      rank({ ...base, balcony: nice, furnished: nice }, [
        home(1500),
        home(2900, { balcony: true, furnished: false }),
      ]),
    ).toMatchObject({
      rents: [2900, 1500],
      texts: [
        "Cumple lo obligatorio, pero no está amoblado.",
        "Cumple lo obligatorio. Falta saber si tiene balcón y si está amoblado.",
      ],
    });
  });

  it("then the cheapest among equals", () => {
    expect(cheapest).toBe("Entre iguales, el más barato.");
    expect(rank(base, [home(2900), home(1500)])).toMatchObject({
      rents: [1500, 2900],
      texts: [
        "Cumple todo lo que pediste y es el más barato de los que lo cumplen.",
        "Cumple todo lo que pediste. Cuesta S/ 1,400 más que el 1.º.",
      ],
    });
  });
});
