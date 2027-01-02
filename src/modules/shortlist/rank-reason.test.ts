import { describe, expect, it } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Facts, Listing } from "@/modules/listings/schema";
import type { Needs } from "@/modules/needs/schema";
import { matchConfig } from "./match-config";
import { rankListings } from "./rank-listings";
import {
  orderExplanation,
  orderExplanationFor,
  rankReasons,
} from "./rank-reason";

const districts = [
  { slug: "lince", name: "Lince" },
  { slug: "jesus-maria", name: "Jesús María" },
];
const must = { priority: "must" } as const;
const nice = { priority: "nice" } as const;
const base = {
  budget: { maxMonthly: 3000, currency: "PEN", ...must },
  districts: { slugs: ["lince"], ...must },
} satisfies Needs;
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
  return {
    rents: result.matches.map(({ listing }) => listing.facts.rent?.amount),
    texts: rankReasons(result.matches),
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

  it("names an appliance that is missing or not stated", () => {
    expect(
      texts({ fridge: nice, washingMachine: nice }, [
        home(1800, { washingMachine: false }),
      ]),
    ).toEqual([
      "Cumple lo obligatorio, pero no tiene lavadora. Falta saber si tiene refrigeradora.",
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
    });
    expect(rank(needs, [home(1500), home(1800)])).toEqual({
      rents: [1500, 1800],
      texts: [
        "Falta confirmar si acepta mascotas.",
        "Falta confirmar si acepta mascotas. Cuesta S/ 300 más que el 1.º.",
      ],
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
    [{ rent: soles(2800), maintenance: null }, "mantenimiento no indicado"],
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

describe("a rent with room for a maintenance not stated", () => {
  const roomy = { maintenance: null };
  const toConfirm =
    "Falta confirmar cuánto cuesta al mes (mantenimiento no indicado).";

  it("is still to confirm in first place, and isn't compared by cost", () => {
    expect(
      rank({ ...base, balcony: nice }, [
        home(1750),
        home(1800),
        home(2000, { ...roomy, balcony: true }),
      ]),
    ).toEqual({
      rents: [2000, 1750, 1800],
      texts: [
        toConfirm,
        "Cumple lo obligatorio. Falta saber si tiene balcón.",
        "Cumple lo obligatorio. Falta saber si tiene balcón. Cuesta S/ 50 más que el 2.º.",
      ],
    });
  });

  it.each([
    [
      "first",
      [home(1000, roomy), home(2900)],
      [toConfirm, "Es el único de la lista que cumple todo lo que pediste."],
    ],
    [
      "in the middle",
      [home(1500), home(1000, roomy), home(2900)],
      [
        "Cumple todo lo que pediste y es el más barato de los que lo cumplen.",
        toConfirm,
        "Cumple todo lo que pediste. Cuesta S/ 1,400 más que el 1.º.",
      ],
    ],
    [
      "last, though not for what it misses",
      [home(1500), home(1000, roomy)],
      ["Es el único de la lista que cumple todo lo que pediste.", toConfirm],
    ],
  ])("doesn't meet everything when it is %s", (_place, listings, expected) => {
    expect(texts({}, listings)).toEqual(expected);
  });

  it("is last only for another must-have to confirm", () => {
    expect(
      texts({ petsAllowed: must }, [
        home(1500, { petsAllowed: true }),
        home(1000, roomy),
      ])[1],
    ).toBe("Va al final: falta confirmar si acepta mascotas.");
  });

  it("isn't said to meet a budget that is a wish", () => {
    const budget = { ...base.budget, ...nice };
    const missing =
      "Falta saber cuánto cuesta al mes (mantenimiento no indicado).";

    expect(texts({ budget }, [home(1000, roomy)])).toEqual([
      `Cumple lo obligatorio. ${missing}`,
    ]);
    expect(
      texts({ ...optional, districts: { slugs: ["jesus-maria"], ...nice } }, [
        home(1000, roomy),
      ]),
    ).toEqual([`Está fuera de los distritos que pediste. ${missing}`]);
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
  const [confirmed, wishes, cheapest, maintenance, ...others] =
    orderExplanation.split(/(?<=\.) /);

  it("puts homes with fewer must-haves to confirm first, though dearer and with fewer wishes", () => {
    expect(confirmed).toBe(
      "Primero, los que tienen menos de lo obligatorio por confirmar.",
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

  it("then says how a maintenance not stated is ordered, with its margin", () => {
    const { maxMonthly } = base.budget;
    const share = matchConfig.maintenanceAllowanceShare;
    const margin = maxMonthly * share;
    const rent = maxMonthly - margin;
    const unstated = { maintenance: null };

    expect(maintenance).toBe(
      `Si falta el mantenimiento pero el alquiler deja libre al menos el ${share * 100} % de tu máximo, lo ordenamos como si el mantenimiento costara eso.`,
    );
    expect(others).toEqual([]);
    expect(rank(base, [home(maxMonthly), home(rent, unstated)]).rents).toEqual([
      maxMonthly,
      rent,
    ]);
    expect(
      rank(base, [home(maxMonthly), home(rent - 1, unstated)]).rents,
    ).toEqual([rent - 1, maxMonthly]);
    expect(
      rank(base, [home(rent + 1, unstated), home(maxMonthly)]),
    ).toMatchObject({
      rents: [maxMonthly, rent + 1],
      texts: [
        expect.any(String),
        "Va al final: falta confirmar cuánto cuesta al mes (mantenimiento no indicado).",
      ],
    });
  });

  it("describes rooms without the maintenance allowance and avoids claiming everything was met", () => {
    expect(orderExplanationFor("room")).toBe(
      [
        "Primero, los que tienen menos de lo obligatorio por confirmar.",
        "Después, los que cumplen más de lo deseable.",
        "Entre iguales, el más barato.",
        "Si falta el mantenimiento, lo ordenamos usando solo el alquiler.",
      ].join(" "),
    );
    expect(orderExplanationFor("either")).toContain(
      "en habitaciones usamos solo el alquiler.",
    );
    expect(orderExplanationFor(undefined)).toBe(orderExplanation);

    const result = texts(
      { homeKind: "either", bedrooms: { min: 2, ...nice } },
      [home(950, { homeKind: "private_room", bedrooms: null })],
    );
    expect(result).toEqual(["Cumple lo obligatorio."]);
  });
});
