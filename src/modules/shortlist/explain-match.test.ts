import { describe, expect, it } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Facts } from "@/modules/listings/schema";
import type { Needs } from "@/modules/needs/schema";
import { byImportance, explainMatch } from "./explain-match";
import { rankListings } from "./rank-listings";
import type { Claim, Explanation } from "./schema";

const districts = [{ slug: "lince", name: "Lince" }];
const needs = {
  budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
} satisfies Needs;

function soles(amount: number) {
  return { amount, currency: "PEN" as const };
}

function explain(
  facts: Partial<Facts> = {},
  changes: Partial<Needs> = {},
): Explanation {
  const { result } = rankListings({
    needs: { ...needs, ...changes },
    listings: [
      {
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
      },
    ],
    districts,
    rate: null,
  });
  if (result.status !== "ranked") throw new Error("The home was excluded");
  return result.matches[0]!.explanation;
}

function texts(claims: Claim[]): string[] {
  return claims.map(({ text }) => text);
}

describe("claims from stored facts", () => {
  it("explains each need the home meets with the stored value", () => {
    const { reasons } = explain(
      {},
      {
        bedrooms: { min: 1, priority: "nice" },
        areaM2: { min: 50, priority: "nice" },
      },
    );

    expect(texts(reasons)).toEqual([
      "Cuesta S/ 1,000 menos que tu máximo",
      "Está en el distrito que pediste",
      "Tiene 2 dormitorios (pediste 1 o más)",
      "Tiene 60 m² (pediste 50 o más)",
    ]);
  });

  it("names each nice-to-have the home breaks as a tradeoff", () => {
    const { tradeoffs } = explain(
      { rent: soles(3200), district: "Ate", bedrooms: 0, areaM2: 35.5 },
      {
        budget: { ...needs.budget, priority: "nice" },
        districts: { ...needs.districts, priority: "nice" },
        bedrooms: { min: 1, priority: "nice" },
        areaM2: { min: 50, priority: "nice" },
      },
    );

    expect(texts(tradeoffs)).toEqual([
      "Cuesta S/ 200 más que tu máximo",
      "Está en otro distrito",
      "Es monoambiente (pediste 1 o más)",
      "Tiene 35.5 m² (pediste 50 o más)",
    ]);
  });

  it.each([
    [{ rent: soles(3000) }, "reasons", "Cuesta justo tu máximo"],
    [{ rent: soles(3000.3) }, "tradeoffs", "Cuesta un poco más que tu máximo"],
    [
      { rent: soles(3200), maintenance: null },
      "tradeoffs",
      "Cuesta S/ 200 más que tu máximo, sin contar mantenimiento",
    ],
  ] as const)("compares the cost %j with the budget", (facts, kind, text) => {
    const budget = { ...needs.budget, priority: "nice" } as const;

    expect(texts(explain(facts, { budget })[kind])).toContain(text);
  });

  it.each([
    [{ rent: null }, "alquiler no indicado"],
    [
      { rent: { amount: 900, currency: null } },
      "moneda del alquiler no indicada",
    ],
    [{ maintenance: null }, "mantenimiento no indicado"],
    [
      { maintenance: { amount: 90, currency: null } },
      "moneda del mantenimiento no indicada",
    ],
    [
      { rent: { amount: 800, currency: "USD" as const } },
      "falta el tipo de cambio",
    ],
  ])("says what the cost lacks for %j", (facts, missing) => {
    expect(texts(explain(facts).unknowns)).toEqual([
      `Presupuesto (obligatorio): ${missing}`,
    ]);
  });

  it('reads "no indicado" for what is not stated, must-haves first', () => {
    const { unknowns } = explain(
      { bedrooms: null },
      {
        bedrooms: { min: 2, priority: "nice" },
        petsAllowed: { priority: "must" },
      },
    );

    expect(texts(unknowns)).toEqual([
      "Mascotas (obligatorio): no indicado",
      "Dormitorios: no indicado",
    ]);
  });

  it.each([
    ["balcony", "Tiene balcón", "No tiene balcón"],
    ["parking", "Tiene estacionamiento", "No tiene estacionamiento"],
    ["petsAllowed", "Acepta mascotas", "No acepta mascotas"],
    ["furnished", "Está amoblado", "No está amoblado"],
    ["fridge", "Tiene refrigeradora", "No tiene refrigeradora"],
    ["washingMachine", "Tiene lavadora", "No tiene lavadora"],
  ] as const)("says whether the home has %s", (feature, yes, no) => {
    const wish = { [feature]: { priority: "nice" } };

    expect(texts(explain({ [feature]: true }, wish).reasons)).toContain(yes);
    expect(texts(explain({ [feature]: false }, wish).tradeoffs)).toEqual([no]);
  });

  const wished = {
    furnished: { priority: "nice" },
    fridge: { priority: "nice" },
    washingMachine: { priority: "nice" },
  } as const;

  it.each([
    [
      { furnished: true, fridge: true, washingMachine: true },
      "reasons",
      "Está amoblado, con refrigeradora y lavadora",
    ],
    [
      { fridge: true, washingMachine: true },
      "reasons",
      "Tiene refrigeradora y lavadora",
    ],
    [
      { furnished: false, fridge: false, washingMachine: false },
      "tradeoffs",
      "No está amoblado ni tiene refrigeradora ni lavadora",
    ],
    [
      { fridge: false, washingMachine: false },
      "tradeoffs",
      "No tiene refrigeradora ni lavadora",
    ],
    [{ fridge: true }, "unknowns", "Amoblado, lavadora: no indicado"],
  ] as const)("says the equipment %j in one sentence", (facts, kind, text) => {
    expect(texts(explain(facts, wished)[kind]).at(-1)).toBe(text);
  });

  it("gives each must-have appliance to confirm its own sentence", () => {
    const { unknowns } = explain(
      { furnished: true },
      {
        furnished: { priority: "must" },
        fridge: { priority: "must" },
        washingMachine: { priority: "must" },
      },
    );

    expect(texts(unknowns)).toEqual([
      "Refrigeradora (obligatorio): no indicado",
      "Lavadora (obligatorio): no indicado",
    ]);
  });

  it("removes a claim without a stored fact", () => {
    const explanation = explainMatch({
      needs: { ...needs, balcony: { priority: "nice" } },
      facts: nothingStated,
      cost: { status: "unknown" },
      checks: [
        { need: "budget", priority: "must", outcome: "met" },
        { need: "districts", priority: "must", outcome: "met" },
        { need: "balcony", priority: "nice", outcome: "met" },
      ],
    });

    expect(explanation.reasons).toEqual([]);
  });
});

describe("what the model finds important", () => {
  const explanation = explain(
    { bedrooms: 1 },
    {
      bedrooms: { min: 2, priority: "nice" },
      areaM2: { min: 50, priority: "nice" },
      balcony: { priority: "nice" },
    },
  );

  it("goes first, and what it leaves out stays", () => {
    const { reasons } = byImportance(explanation, {
      rank: 1,
      reasons: ["areaM2", "districts"],
      tradeoffs: [],
    });

    expect(reasons.map(({ need }) => need)).toEqual([
      "areaM2",
      "districts",
      "budget",
    ]);
  });

  it("moves the equipment sentence for any thing it covers", () => {
    const { reasons } = byImportance(
      explain(
        { furnished: true, washingMachine: true },
        {
          furnished: { priority: "nice" },
          washingMachine: { priority: "nice" },
        },
      ),
      { rank: 1, reasons: ["washingMachine"], tradeoffs: [] },
    );

    expect(reasons[0]?.text).toBe("Está amoblado, con lavadora");
  });

  it("adds no claim that the stored facts do not back", () => {
    const claimed = byImportance(explanation, {
      rank: 1,
      reasons: ["balcony", "bedrooms", "parking"],
      tradeoffs: ["budget", "furnished"],
    });

    expect(claimed).toEqual(explanation);
  });
});
