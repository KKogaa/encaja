// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getBalance } from "@/modules/credits/data";
import { fakeDb } from "../../../tests/fake-db";
import { checkAlerts } from "./check-alerts";

const fake = fakeDb();
const listings = vi.hoisted(() => vi.fn());
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ hasVerifiedEmail: async () => true }));
vi.mock("@/modules/districts/data", () => ({
  listDistricts: async () => [{ slug: "lince", name: "Lince" }],
}));
vi.mock("@/modules/exchange-rate/data", () => ({
  latestExchangeRate: async () => undefined,
}));
vi.mock("@/modules/shared-listings/data", () => ({
  getActiveSharedListings: listings,
}));

const needs = {
  budget: { maxMonthly: 2000, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};

function home(code: string, homeKind: string | null = "whole_home") {
  return {
    sourceId: "partner",
    code,
    url: null,
    facts: {
      rent: { amount: 1500, currency: "PEN" },
      maintenance: "included",
      areaM2: null,
      bedrooms: homeKind === "whole_home" || homeKind === null ? 2 : null,
      district: "Lince",
      homeKind,
    },
    source: { name: "Partner" },
    lastSeenAt: null,
  };
}

function share(codes: string[], extractoUnavailable = false) {
  listings.mockResolvedValue({
    listings: codes.map((code) => home(code)),
    extractoUnavailable,
  });
}

const checked = (...outcomes: string[]) => ({ status: "checked", outcomes });

beforeEach(() => {
  fake.reset();
  fake.insert("alertSetting", { ownerId: "renter", monthlyCredits: 1 });
  fake.insert("search", { ownerId: "renter", needs });
  listings.mockReset();
  share(["a"]);
});

describe("match alerts", () => {
  it("send a home once, for 1 credit", async () => {
    fake.rows("alertSetting")[0]!.monthlyCredits = 5;

    expect(await checkAlerts()).toEqual(checked("sent"));
    expect(await checkAlerts()).toEqual(checked("no_match"));

    expect(fake.rows("alertDigest")).toHaveLength(1);
    expect(await getBalance("renter")).toBe(2);
  });

  it("send nothing for a home well under budget whose maintenance isn't stated", async () => {
    const unstated = home("a");
    unstated.facts.rent.amount = 1000;
    listings.mockResolvedValue({
      listings: [
        { ...unstated, facts: { ...unstated.facts, maintenance: null } },
      ],
      extractoUnavailable: false,
    });
    const balance = await getBalance("renter");

    expect(await checkAlerts()).toEqual(checked("no_match"));

    expect(fake.rows("alertDigest")).toEqual([]);
    expect(await getBalance("renter")).toBe(balance);
  });

  it("stop at the month's limit", async () => {
    await checkAlerts();
    share(["a", "b"]);

    expect(await checkAlerts()).toEqual(checked("alert_limit"));
    expect(await getBalance("renter")).toBe(2);
  });

  it("send nothing during an outage and the homes on the next run", async () => {
    share(["a"], true);

    expect(await checkAlerts()).toEqual({ status: "homes_unavailable" });
    expect(fake.rows("alertDigest")).toEqual([]);
    expect(await getBalance("renter")).toBe(3);

    share(["a", "b"]);

    expect(await checkAlerts()).toEqual(checked("sent"));
    expect(fake.rows("alertedHome")).toHaveLength(2);
  });

  it("read the homes that allow paid use once for every account", async () => {
    fake.insert("alertSetting", { ownerId: "other", monthlyCredits: 1 });
    fake.insert("search", { ownerId: "other", needs });

    expect(await checkAlerts()).toEqual(checked("sent", "sent"));
    expect(listings).toHaveBeenCalledExactlyOnceWith({
      use: "paid",
      rooms: true,
    });
  });

  it("sends a room alert when every must-have is stated, and skips a room that only lacks maintenance", async () => {
    fake.rows("search")[0]!.needs = { ...needs, homeKind: "room" };
    const room = home("room-a", "private_room");
    listings.mockResolvedValue({
      listings: [room],
      extractoUnavailable: false,
    });

    expect(await checkAlerts()).toEqual(checked("sent"));
    expect(fake.rows("alertDigest")).toHaveLength(1);
    expect(await getBalance("renter")).toBe(2);

    fake.reset();
    fake.insert("alertSetting", { ownerId: "renter", monthlyCredits: 1 });
    fake.insert("search", {
      ownerId: "renter",
      needs: { ...needs, homeKind: "room" },
    });
    const noMaintenance = home("room-b", "private_room");
    noMaintenance.facts.rent.amount = 900;
    listings.mockResolvedValue({
      listings: [
        {
          ...noMaintenance,
          facts: { ...noMaintenance.facts, maintenance: null },
        },
      ],
      extractoUnavailable: false,
    });

    expect(await checkAlerts()).toEqual(checked("no_match"));
    expect(fake.rows("alertDigest")).toEqual([]);
    expect(await getBalance("renter")).toBe(3);
  });

  it("never charges for a whole home in a room search or a room in a whole-home search", async () => {
    fake.insert("alertSetting", { ownerId: "room-seeker", monthlyCredits: 1 });
    fake.insert("search", {
      ownerId: "room-seeker",
      needs: { ...needs, homeKind: "room" },
    });
    listings.mockResolvedValue({
      listings: [home("whole")],
      extractoUnavailable: false,
    });

    expect(await checkAlerts()).toEqual(checked("sent", "no_match"));
    expect(await getBalance("room-seeker")).toBe(3);

    fake.reset();
    fake.insert("alertSetting", { ownerId: "home-seeker", monthlyCredits: 1 });
    fake.insert("search", { ownerId: "home-seeker", needs });
    listings.mockResolvedValue({
      listings: [home("room", "private_room")],
      extractoUnavailable: false,
    });

    expect(await checkAlerts()).toEqual(checked("no_match"));
    expect(await getBalance("home-seeker")).toBe(3);
  });
});

describe("match alerts with a search to buy", () => {
  it("send nothing and charge nothing", async () => {
    fake.rows("search")[0]!.needs = {
      operation: "buy",
      budget: { maxTotal: 150000, currency: "USD", priority: "must" },
      districts: { slugs: ["lince"], priority: "must" },
    };
    const balance = await getBalance("renter");

    expect(await checkAlerts()).toEqual(checked("no_match"));
    expect(fake.rows("alertDigest")).toEqual([]);
    expect(await getBalance("renter")).toBe(balance);
  });
});
