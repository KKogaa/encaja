import { describe, expect, it } from "vitest";
import { incompleteMessage, missingNeeds, questionFor } from "./missing-needs";

const covered = [
  { slug: "jesus-maria", name: "Jesús María" },
  { slug: "lince", name: "Lince" },
  { slug: "miraflores", name: "Miraflores" },
];

describe("missingNeeds", () => {
  it("reports budget and districts when absent", () => {
    expect(missingNeeds({})).toEqual(["budget", "districts"]);
  });

  it("reports only districts when only uncovered districts were read", () => {
    expect(
      missingNeeds({
        budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
      }),
    ).toEqual(["districts"]);
  });

  it("reports only budget when districts are present", () => {
    expect(
      missingNeeds({
        districts: { slugs: ["lince"], priority: "must" },
      }),
    ).toEqual(["budget"]);
  });

  it("takes a place instead of a district", () => {
    expect(
      missingNeeds({
        near: {
          place: "parque-inventado",
          name: "Parque Inventado",
          maxMeters: 1_000,
          priority: "must",
        },
      }),
    ).toEqual(["budget"]);
  });

  it("reports nothing when both are present", () => {
    expect(
      missingNeeds({
        budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
        districts: { slugs: ["lince"], priority: "must" },
      }),
    ).toEqual([]);
  });
});

describe("questionFor", () => {
  it("asks for budget when only budget is missing", () => {
    expect(questionFor(["budget"], covered, null, 200)).toBe(
      "¿Cuánto puedes pagar al mes, como máximo?",
    );
  });

  it("asks for currency too when budget is missing and the model also asked", () => {
    expect(questionFor(["budget"], covered, "¿Soles o dólares?", 200)).toBe(
      "¿Cuánto puedes pagar al mes, como máximo: en soles o en dólares?",
    );
  });

  it("asks for a district in Lima Metropolitana instead of listing all districts", () => {
    expect(questionFor(["districts"], covered, "¿Dónde?", 200)).toBe(
      "¿En qué distrito? Cubrimos los distritos de Lima Metropolitana.",
    );
  });

  it("asks for both when both are missing", () => {
    expect(questionFor(["budget", "districts"], covered, null, 200)).toBe(
      "¿Cuánto puedes pagar al mes y en qué distrito?",
    );
    expect(
      questionFor(["budget", "districts"], covered, "¿En soles?", 200),
    ).toBe(
      "¿Cuánto puedes pagar al mes (en soles o en dólares) y en qué distrito?",
    );
  });

  it("keeps and caps the model question only when nothing is missing", () => {
    const long = `¿${"a".repeat(250)}?`;
    const result = questionFor([], covered, long, 200);
    expect(result).toHaveLength(200);
    expect(questionFor([], covered, "   ", 200)).toBeUndefined();
  });
});

describe("incompleteMessage", () => {
  it("names what is still missing", () => {
    expect(incompleteMessage(["budget"])).toBe("Aún nos falta tu presupuesto.");
    expect(incompleteMessage(["districts"])).toBe("Aún nos falta el distrito.");
    expect(incompleteMessage(["budget", "districts"])).toBe(
      "Aún nos falta tu presupuesto y el distrito.",
    );
  });
});
