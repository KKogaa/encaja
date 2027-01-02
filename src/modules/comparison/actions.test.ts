// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readSavedToCompareAction } from "./actions";

const { readViews, locate } = vi.hoisted(() => ({
  readViews: vi.fn(),
  locate: vi.fn(),
}));
vi.mock("@/modules/saved-homes/live-homes", () => ({
  readLiveSavedHomes: readViews,
}));
vi.mock("@/modules/shortlist/home-distances", () => ({
  withDistances: locate,
}));
vi.mock("@/modules/districts/data", () => ({ listDistricts: async () => [] }));
vi.mock("./own-comparison", () => ({}));

const kept = {
  id: "extracto/E1",
  kind: "home",
  district: null,
  savedAt: "2026-12-12T12:00:00.000Z",
};
const needs = { budget: { maxMonthly: 3000, currency: "PEN" } };

describe("readSavedToCompareAction", () => {
  beforeEach(() => {
    readViews.mockReset().mockResolvedValue([
      { status: "live", kind: "home", home: { id: kept.id } },
      { status: "gone", id: "extracto/G1" },
    ]);
    locate.mockReset().mockResolvedValue({
      listings: [{ id: kept.id, distance: { meters: 300 } }],
    });
  });

  it("gives saved rentals their distance and leaves the rest alone", async () => {
    const views = await readSavedToCompareAction(
      {
        budget: { ...needs.budget, priority: "must" },
        districts: { slugs: ["lince"], priority: "must" },
      },
      [kept],
    );

    expect(views).toMatchObject([
      { home: { distance: { meters: 300 } } },
      { status: "gone" },
    ]);
  });

  it("refuses needs that aren't valid", async () => {
    await expect(readSavedToCompareAction({}, [kept])).rejects.toThrow(
      "The needs are not valid",
    );
    expect(readViews).not.toHaveBeenCalled();
  });
});
