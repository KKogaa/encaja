import { describe, expect, it } from "vitest";
import { z } from "zod";
import { answerSchema } from "./reading";
import { needsTools, questionSchema } from "./search-tools";

const { tools } = needsTools(false);
if (!("ask_renter" in tools)) throw new Error("ask_renter is not offered");
const { ask_renter: ask, search_homes: search } = tools;

describe("needsTools", () => {
  it("reads a field missing from a question as not stated", () => {
    const bedrooms = { min: 2, priority: "must" };

    expect(ask.args.parse({ question: "¿Soles o dólares?", bedrooms })).toEqual(
      {
        question: "¿Soles o dólares?",
        operation: null,
        homeKind: null,
        budget: null,
        districts: null,
        bedrooms,
        areaM2: null,
        balcony: null,
        parking: null,
        petsAllowed: null,
        furnished: null,
        fridge: null,
        washingMachine: null,
        otherRequirements: [],
      },
    );
  });

  it("still asks the model for every field", () => {
    expect(z.toJSONSchema(ask.args)).toEqual(
      z.toJSONSchema(answerSchema.extend({ question: questionSchema })),
    );
  });

  it("refuses a question without its text and a search with a missing field", () => {
    expect(ask.args.safeParse({}).success).toBe(false);
    expect(search.args.safeParse({ budget: null }).success).toBe(false);
  });
});
