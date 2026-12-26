import { beforeEach, describe, expect, it, vi } from "vitest";
import { callsWith } from "../../../tests/tool-call";
import { readDescription } from "./read-description";

const mocks = vi.hoisted(() => ({
  callTool: vi.fn(),
  listDistricts: vi.fn(),
}));

vi.mock("@/server/ai/call-tool", () => ({ callTool: mocks.callTool }));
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

function modelSays(answer: object) {
  mocks.callTool.mockImplementation(callsWith(answer));
}

function toolsOffered() {
  return Object.keys(mocks.callTool.mock.calls[0]![0].tools);
}

describe("readDescription", () => {
  beforeEach(() => {
    mocks.callTool.mockReset();
    mocks.listDistricts.mockReset().mockResolvedValue([
      { slug: "lince", name: "Lince" },
      { slug: "miraflores", name: "Miraflores" },
    ]);
  });

  it("keeps what was already read when the model asks a question", async () => {
    modelSays({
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

  it("can only search on a follow-up", async () => {
    modelSays({
      ...baseAnswer,
      question: "¿Algo más?",
    });

    const result = await readDescription({
      text: "2 cuartos",
      followUp: { question: "¿Qué distrito?", answer: "Lince" },
    });

    expect(result.status).toBe("read");
    expect(toolsOffered()).toEqual(["search_homes"]);
  });

  it("turns the arguments of a search into the needs", async () => {
    modelSays({
      ...baseAnswer,
      budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
      districts: { names: ["Lince"], priority: "must" },
    });

    expect(await readDescription({ text: "2 cuartos en Lince" })).toEqual({
      status: "read",
      draft: {
        budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
        districts: { slugs: ["lince"], priority: "must" },
        bedrooms: { min: 2, priority: "must" },
      },
      uncovered: [],
      ignored: [],
    });
    expect(toolsOffered()).toEqual(["search_homes", "ask_renter"]);
  });

  it("reports a failure when the model makes no usable call", async () => {
    mocks.callTool.mockResolvedValue(undefined);

    expect(await readDescription({ text: "2 cuartos" })).toEqual({
      status: "failed",
    });
  });
});
