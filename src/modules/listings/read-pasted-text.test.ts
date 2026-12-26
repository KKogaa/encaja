// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nothingStated } from "./correct-facts";
import { readPastedText } from "./read-pasted-text";
import { answerSchema } from "./reading";

const answer = vi.fn();
vi.mock("@/server/ai/ask-model", () => ({ askModel: () => answer() }));
vi.mock("@/modules/districts/data", () => ({ listDistricts: async () => [] }));

beforeEach(() => answer.mockReset());

describe("readPastedText", () => {
  it("keeps the features the text states", async () => {
    const facts = { ...nothingStated, areaM2: 60, petsAllowed: false };
    answer.mockResolvedValue({ offer: "rental", ...facts });

    expect(await readPastedText("60 m2, no se aceptan mascotas")).toMatchObject(
      { status: "read", listing: { facts } },
    );
  });

  it("does not take features alone for a listing", async () => {
    answer.mockResolvedValue({
      offer: "rental",
      ...nothingStated,
      balcony: true,
      furnished: true,
    });

    expect(await readPastedText("Amoblado y con balcón")).toEqual({
      status: "rejected",
      reason: "no_facts",
    });
  });

  it("keeps fridge and washingMachine out of the model's answer", () => {
    expect(answerSchema.shape).not.toHaveProperty("fridge");
    expect(answerSchema.shape).not.toHaveProperty("washingMachine");
  });
});
