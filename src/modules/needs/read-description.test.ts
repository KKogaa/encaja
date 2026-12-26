import { beforeEach, describe, expect, it, vi } from "vitest";
import { readDescription } from "./read-description";

const mocks = vi.hoisted(() => ({
  askModel: vi.fn(),
  listDistricts: vi.fn(),
}));

vi.mock("@/server/ai/ask-model", () => ({ askModel: mocks.askModel }));
vi.mock("@/modules/districts/data", () => ({
  listDistricts: mocks.listDistricts,
}));

const baseAnswer = {
  question: null,
  budget: null,
  districts: null,
  bedrooms: { min: 2, priority: "must" as const },
  areaM2: null,
  balcony: null,
  parking: null,
  petsAllowed: null,
  furnished: null,
  otherRequirements: [],
};

describe("readDescription", () => {
  beforeEach(() => {
    mocks.askModel.mockReset();
    mocks.listDistricts.mockReset().mockResolvedValue([
      { slug: "lince", name: "Lince" },
      { slug: "miraflores", name: "Miraflores" },
    ]);
  });

  it("keeps what was already read when the model asks a question", async () => {
    mocks.askModel.mockResolvedValue({
      ...baseAnswer,
      question: "¿Los 2500 son soles o dólares?",
      districts: { names: ["Lince", "Barranco"], priority: "must" },
      otherRequirements: ["cerca del parque"],
    });

    const result = await readDescription({ text: "2 cuartos en Lince" });

    expect(result).toEqual({
      status: "question",
      question: "¿Los 2500 son soles o dólares?",
      partial: {
        status: "read",
        draft: {
          districts: { slugs: ["lince"], priority: "must" },
          bedrooms: { min: 2, priority: "must" },
        },
        uncovered: ["Barranco"],
        ignored: ["cerca del parque"],
      },
    });
  });

  it("returns the reading instead of asking again on a follow-up", async () => {
    mocks.askModel.mockResolvedValue({
      ...baseAnswer,
      question: "¿Algo más?",
    });

    const result = await readDescription({
      text: "2 cuartos",
      followUp: { question: "¿Qué distrito?", answer: "Lince" },
    });

    expect(result.status).toBe("read");
  });
});
