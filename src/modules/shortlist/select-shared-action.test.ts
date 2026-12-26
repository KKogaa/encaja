import { beforeEach, describe, expect, it, vi } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Needs } from "@/modules/needs/schema";
import { selectSharedAction } from "./actions";

const readShared = vi.hoisted(() => vi.fn());
vi.mock("@/modules/shared-listings/data", () => ({
  getActiveSharedListings: readShared,
}));
vi.mock("@/modules/districts/data", () => ({
  listDistricts: async () => [{ slug: "lince", name: "Lince" }],
}));
vi.mock("@/modules/exchange-rate/data", () => ({
  latestExchangeRate: async () => null,
}));

const needs: Needs = {
  budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
  districts: { slugs: ["nowhere", "lince"], priority: "must" },
};

describe("selectSharedAction", () => {
  beforeEach(() => {
    readShared.mockReset().mockResolvedValue([
      {
        sourceId: "test-agency",
        code: "A",
        facts: {
          ...nothingStated,
          rent: { amount: 2000, currency: "PEN" },
          maintenance: "included",
          district: "Lince",
        },
        url: null,
        source: { name: "Inmobiliaria de Prueba" },
      },
    ]);
  });

  it("returns the shared homes that fit a visitor's needs", async () => {
    await expect(selectSharedAction(needs)).resolves.toMatchObject({
      homes: [{ id: "test-agency/A" }],
      leftOut: { total: 0 },
    });
  });

  it("refuses other input without repeating it, and reads nothing", async () => {
    const error = await selectSharedAction({
      ...needs,
      "a private note": true,
    }).catch((thrown: unknown) => thrown);

    expect(error).toEqual(new Error("The needs are not valid"));
    expect(readShared).not.toHaveBeenCalled();
  });
});
