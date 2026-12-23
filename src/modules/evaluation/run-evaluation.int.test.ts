import { describe, expect, it, vi } from "vitest";
import { replayAi } from "./ai";
import { fullReport, passed, summary } from "./report";
import { runEvaluation, type TestSet } from "./run-evaluation";
import type { SavedAnswers } from "./saved-answers";
import { rate, type TestCase } from "./test-set/cases";
import type { TestListing } from "./test-set/listings";

function home(id: string, rent: number, bedrooms: number): TestListing {
  return {
    id,
    text: `Alquilo en Lince, ${bedrooms} dormitorios, S/ ${rent} con mantenimiento.`,
    facts: {
      rent: { amount: rent, currency: "PEN" },
      maintenance: "included",
      areaM2: null,
      bedrooms,
      district: "Lince",
    },
  };
}

const cheap = home("A", 1500, 2);
const small = home("B", 1600, 1);
const testCase: TestCase = {
  id: "P1",
  about: "planted",
  request: "2 dormitorios en Lince, máximo 2000 soles.",
  needs: {
    budget: { maxMonthly: 2000, currency: "PEN", priority: "must" },
    districts: { slugs: ["lince"], priority: "must" },
    bedrooms: { min: 2, priority: "must" },
  },
  listings: ["A", "B"],
  best: "A",
  breaks: ["B"],
};
const testSet: TestSet = {
  cases: [testCase],
  listings: [cheap, small],
  rate,
};

const stated = {
  question: null,
  budget: testCase.needs.budget,
  districts: { names: ["Lince"], priority: "must" },
  bedrooms: testCase.needs.bedrooms,
  areaM2: null,
  balcony: null,
  parking: null,
  petsAllowed: null,
  furnished: null,
  otherRequirements: [],
};

function answers(changed: Partial<SavedAnswers> = {}): SavedAnswers {
  return {
    origin: "planted",
    listings: {
      A: { offer: "rental", ...cheap.facts },
      B: { offer: "rental", ...small.facts },
    },
    requests: { P1: [stated] },
    explanations: {
      P1: { homes: [{ rank: 1, reasons: [], tradeoffs: [] }] },
    },
    ...changed,
  };
}

function evaluate(saved: SavedAnswers, set: TestSet = testSet) {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  return runEvaluation(set, replayAi(saved));
}

describe("the evaluation", () => {
  it("passes correct answers", async () => {
    const evaluation = await evaluate(answers());

    expect(evaluation.failures).toEqual([]);
    expect(evaluation.top3).toEqual({ hits: 1, of: 1 });
    expect(passed(evaluation)).toBe(true);
  });

  it("names an invented listing fact and the sentence built on it", async () => {
    const evaluation = await evaluate(
      answers({
        listings: {
          A: { offer: "rental", ...cheap.facts, areaM2: 90 },
          B: { offer: "rental", ...small.facts },
        },
        requests: {
          P1: [{ ...stated, areaM2: { min: 50, priority: "nice" } }],
        },
      }),
    );

    expect(evaluation.failures).toEqual([
      { kind: "invented", where: "A", detail: "areaM2" },
      { kind: "invented", where: "P1", detail: "areaM2" },
      { kind: "invented", where: "P1", detail: "explanation of A: areaM2" },
    ]);
    expect(passed(evaluation)).toBe(false);
  });

  it("names a shown home that breaks a must-have", async () => {
    const evaluation = await evaluate(
      answers({
        listings: {
          A: { offer: "rental", ...cheap.facts },
          B: { offer: "rental", ...small.facts, bedrooms: 2 },
        },
      }),
    );

    expect(evaluation.failures).toContainEqual({
      kind: "must_have",
      where: "P1",
      detail: "B",
    });
    expect(passed(evaluation)).toBe(false);
  });

  it("names a case whose best home is not in the top 3", async () => {
    const evaluation = await evaluate(
      answers({ requests: { P1: [{ ...stated, districts: null }] } }),
    );

    expect(summary(evaluation, "planted")).toContain("top_3 P1: A");
    expect(passed(evaluation)).toBe(false);
  });

  it("shows where the model's order differs from the form's", async () => {
    const evaluation = await evaluate(
      answers({
        explanations: {
          P1: {
            homes: [
              { rank: 1, reasons: ["bedrooms", "districts"], tradeoffs: [] },
            ],
          },
        },
      }),
    );

    expect(fullReport(evaluation, "planted")).toContain(
      "- P1 A: budget, districts, bedrooms → bedrooms, districts, budget",
    );
  });

  it("fails when the model can't order the explanations", async () => {
    const evaluation = await evaluate(
      answers({ explanations: { P1: { wrong: true } } }),
    );

    expect(summary(evaluation, "planted")).toContain(
      "not_read P1: explanations not ordered",
    );
    expect(passed(evaluation)).toBe(false);
  });

  it("stops at a missing saved answer", async () => {
    await expect(evaluate(answers({ requests: {} }))).rejects.toThrow(
      "No saved answer for requests P1",
    );
  });
});
