// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getBalance } from "@/modules/credits/data";
import { fakeDb } from "../../../tests/fake-db";
import { checkAlerts } from "./check-alerts";

const fake = fakeDb();
const listings = vi.fn();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ hasVerifiedEmail: async () => true }));
vi.mock("@/modules/districts/data", () => ({
  listDistricts: async () => [{ slug: "lince", name: "Lince" }],
}));
vi.mock("@/modules/exchange-rate/data", () => ({
  latestExchangeRate: async () => undefined,
}));
vi.mock("@/modules/shared-listings/data", () => ({
  getActiveSharedListings: () => listings(),
}));

const needs = {
  budget: { maxMonthly: 2000, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};

function home(code: string, paidUse = true) {
  return {
    sourceId: "partner",
    code,
    url: null,
    facts: {
      rent: { amount: 1500, currency: "PEN" },
      maintenance: "included",
      areaM2: null,
      bedrooms: 2,
      district: "Lince",
    },
    source: { name: "Partner", allows: { paidUse } },
    importedAt: new Date(),
  };
}

beforeEach(() => {
  fake.reset();
  fake.insert("alertSetting", { ownerId: "renter", monthlyCredits: 1 });
  fake.insert("search", { ownerId: "renter", needs });
  listings.mockResolvedValue([home("a")]);
});

describe("match alerts", () => {
  it("send a home once, for 1 credit", async () => {
    fake.rows("alertSetting")[0]!.monthlyCredits = 5;

    expect(await checkAlerts()).toEqual(["sent"]);
    expect(await checkAlerts()).toEqual(["no_match"]);

    expect(fake.rows("alertDigest")).toHaveLength(1);
    expect(await getBalance("renter")).toBe(2);
  });

  it("stop at the month's limit", async () => {
    await checkAlerts();
    listings.mockResolvedValue([home("a"), home("b")]);

    expect(await checkAlerts()).toEqual(["alert_limit"]);
    expect(await getBalance("renter")).toBe(2);
  });

  it("charge nothing for a source that doesn't allow paid use", async () => {
    listings.mockResolvedValue([home("a", false)]);

    await checkAlerts();

    expect(fake.rows("alertDigest")).toEqual([]);
    expect(await getBalance("renter")).toBe(3);
  });
});
