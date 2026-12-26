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

function home(sourceId: string, amount: number, lastSeenAt: Date | null) {
  return {
    sourceId,
    code: "A",
    facts: {
      ...nothingStated,
      rent: { amount, currency: "PEN" },
      maintenance: "included",
      district: "Lince",
    },
    url: null,
    source: { name: "Inmobiliaria de Prueba" },
    lastSeenAt,
  };
}

const seen = new Date("2026-12-20T15:00:00Z");
const imported = home("test-agency", 2000, null);

describe("selectSharedAction", () => {
  beforeEach(() => {
    readShared.mockReset().mockResolvedValue({
      listings: [imported],
      extractoUnavailable: false,
    });
  });

  it("returns the shared homes that fit a visitor's needs", async () => {
    await expect(selectSharedAction(needs)).resolves.toMatchObject({
      homes: [{ id: "test-agency/A" }],
      leftOut: { total: 0 },
      extractoUnavailable: false,
    });
    expect(readShared).toHaveBeenCalledExactlyOnceWith({ use: "free" });
  });

  it("chooses among extracto's homes and the imported ones", async () => {
    readShared.mockResolvedValue({
      listings: [
        imported,
        home("extracto", 1500, seen),
        { ...home("extracto", 9000, seen), code: "B" },
      ],
      extractoUnavailable: false,
    });

    const { homes, leftOut } = await selectSharedAction(needs);

    expect(homes.map(({ id, lastSeenAt }) => [id, lastSeenAt])).toEqual([
      ["test-agency/A", undefined],
      ["extracto/A", seen],
    ]);
    expect(leftOut.total).toBe(1);
  });

  it("returns the other homes and says when extracto's are missing", async () => {
    readShared.mockResolvedValue({
      listings: [imported],
      extractoUnavailable: true,
    });

    await expect(selectSharedAction(needs)).resolves.toMatchObject({
      homes: [{ id: "test-agency/A" }],
      extractoUnavailable: true,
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
