// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import { fakeDb } from "../../../tests/fake-db";
import { getOwnAlerts } from "./data";

const fake = fakeDb();
const listings = vi.hoisted(() => vi.fn());
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ hasVerifiedEmail: async () => true }));
vi.mock("@/modules/districts/data", () => ({
  listDistricts: async () => [{ slug: "lince", name: "Lince" }],
}));
vi.mock("@/modules/exchange-rate/data", () => ({
  latestExchangeRate: async () => null,
}));
vi.mock("@/modules/shared-listings/data", () => ({
  getActiveSharedListings: listings,
}));

const needs = {
  budget: { maxMonthly: 2000, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};

const partnerHome = {
  sourceId: "partner",
  code: "a",
  url: null,
  facts: {
    ...nothingStated,
    rent: { amount: 1500, currency: "PEN" },
    maintenance: "included",
    district: "Lince",
  },
  source: { name: "Partner" },
  lastSeenAt: null,
};

beforeEach(() => {
  fake.reset();
  fake.insert("alertDigest", {
    ownerId: "renter",
    needs,
    homes: {
      create: ["partner/a", "partner/gone", "extracto/x"].map((homeId) => ({
        ownerId: "renter",
        homeId,
      })),
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("getOwnAlerts", () => {
  it("counts this month's alerts, in Lima, and reads the balance", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T12:00:00Z"));
    listings.mockResolvedValue({ listings: [], extractoUnavailable: false });
    for (const createdAt of ["2026-12-01T04:59:00Z", "2026-12-01T05:00:00Z"])
      fake.insert("alertDigest", {
        ownerId: "other",
        needs,
        createdAt: new Date(createdAt),
        homes: { create: [] },
      });

    expect(await getOwnAlerts("other")).toMatchObject({ spent: 1, balance: 3 });
  });

  it.each([
    ["not loaded during an outage", true, { hidden: 1, notLoaded: 1 }],
    ["gone once the read works", false, { hidden: 2, notLoaded: 0 }],
  ])(
    "counts extracto's missing homes as %s",
    async (_, extractoUnavailable, counts) => {
      listings.mockResolvedValue({
        listings: [partnerHome],
        extractoUnavailable,
      });

      const { digests } = await getOwnAlerts("renter");

      expect(digests).toMatchObject([
        { matches: [{ listing: { id: "partner/a" } }], ...counts },
      ]);
    },
  );
});
