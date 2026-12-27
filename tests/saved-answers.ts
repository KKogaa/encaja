import type { Answer } from "@/modules/needs/reading";

const nothingStated: Answer = {
  question: null,
  operation: null,
  homeKind: null,
  budget: null,
  districts: null,
  bedrooms: null,
  areaM2: null,
  balcony: null,
  parking: null,
  petsAllowed: null,
  furnished: null,
  fridge: null,
  washingMachine: null,
  otherRequirements: [],
};

/** Invented model answers: what reading a description could return. */
export function savedAnswer(stated: Partial<Answer>): Answer {
  return { ...nothingStated, ...stated };
}

/** "2 cuartos en Lince, máximo 2500, ojalá con balcón" */
export const lince = savedAnswer({
  budget: {
    maxMonthly: 2500,
    currency: "PEN",
    priority: "must",
    period: null,
  },
  districts: { names: ["Lince"], priority: "must" },
  bedrooms: { min: 2, priority: "must" },
  balcony: { priority: "nice" },
});
