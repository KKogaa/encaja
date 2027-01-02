// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getBalance } from "@/modules/credits/data";
import { fakeDb } from "../../../tests/fake-db";
import { joinedHomes } from "../../../tests/joined-homes";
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
vi.mock("@/modules/places/data", () => ({
  placeById: () => ({
    name: "Parque Inventado",
    reach: { lince: 0 },
    shape: { type: "point", points: [[[-12.1, -77.03]]] },
  }),
}));
const readCodes = vi.hoisted(() => vi.fn());
vi.mock("@/modules/extracto-homes/codes", () => ({
  readCurrentCodes: readCodes,
}));
const readSales = vi.hoisted(() => vi.fn());
vi.mock("@/modules/extracto-homes/sales", () => ({
  getActiveExtractoSales: readSales,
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

const buying = {
  operation: "buy",
  budget: { maxTotal: 150000, currency: "USD", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};

function sale(code: string) {
  return {
    code,
    url: null,
    facts: {
      propertyType: "apartment",
      salePrice: { amount: 120000, currency: "USD" },
      maintenance: null,
      areaM2: 70,
      builtAreaM2: null,
      ageYears: null,
      saleCondition: null,
      bedrooms: 2,
      district: "Lince",
      balcony: null,
      parking: null,
      petsAllowed: null,
      furnished: null,
      address: null,
    },
    lastSeenAt: undefined,
  };
}

function sell(codes: string[], salesUnavailable = false) {
  readSales.mockResolvedValue({
    homes: codes.map(sale),
    salesUnavailable,
    source: { name: "Partner" },
  });
}

const checked = (...outcomes: string[]) => ({ status: "checked", outcomes });

beforeEach(() => {
  fake.reset();
  fake.insert("alertSetting", { ownerId: "renter", monthlyCredits: 1 });
  fake.insert("search", { ownerId: "renter", needs });
  listings.mockReset();
  share(["a"]);
  readCodes.mockReset().mockImplementation(joinedHomes());
  readSales.mockReset();
  sell([]);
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

describe("match alerts near a place", () => {
  const near = {
    place: "parque-inventado",
    name: "Parque Inventado",
    maxMeters: 1_000,
    priority: "must",
  };
  const at = (latitude: number) => ({
    ...home("a"),
    coordinates: { latitude, longitude: -77.03, approximate: false },
  });

  it.each([
    ["sends a home confirmed near", at(-12.101), "sent"],
    ["is silent for a farther home", at(-12.2), "no_match"],
    ["is silent for a home without a position", home("a"), "no_match"],
  ])("%s", async (_case, listing, outcome) => {
    fake.rows("search")[0]!.needs = { budget: needs.budget, near };
    listings.mockResolvedValue({
      listings: [listing],
      extractoUnavailable: false,
    });

    expect(await checkAlerts()).toEqual(checked(outcome));
  });
});

describe("match alerts for homes that extracto joined", () => {
  const shareExtracto = (...codes: string[]) =>
    listings.mockResolvedValue({
      listings: codes.map((code) => ({ ...home(code), sourceId: "extracto" })),
      extractoUnavailable: false,
    });

  beforeEach(() => {
    fake.rows("alertSetting")[0]!.monthlyCredits = 5;
    shareExtracto("old");
  });

  it("never send or charge a home again under its new code", async () => {
    expect(await checkAlerts()).toEqual(checked("sent"));
    shareExtracto("new");
    readCodes.mockImplementation(joinedHomes({ old: "new" }));

    expect(await checkAlerts()).toEqual(checked("no_match"));
    expect(fake.rows("alertDigest")).toHaveLength(1);
    expect(await getBalance("renter")).toBe(2);
  });

  it("never send a home again when its list was read before the join", async () => {
    await checkAlerts();
    readCodes.mockImplementation(joinedHomes({ old: "new" }));

    expect(await checkAlerts()).toEqual(checked("no_match"));
    expect(await getBalance("renter")).toBe(2);
  });

  it("never send the other home of a pair joined after the list was read", async () => {
    await checkAlerts();
    shareExtracto("old", "older");
    readCodes.mockImplementation(joinedHomes({ older: "old" }));

    expect(await checkAlerts()).toEqual(checked("no_match"));
    expect(fake.rows("alertDigest")).toHaveLength(1);
    expect(await getBalance("renter")).toBe(2);
  });

  it("still send another home after a join", async () => {
    await checkAlerts();
    shareExtracto("new", "other");
    readCodes.mockImplementation(joinedHomes({ old: "new" }));

    expect(await checkAlerts()).toEqual(checked("sent"));
    expect(fake.rows("alertedHome").map(({ homeId }) => homeId)).toEqual([
      "extracto/old",
      "extracto/other",
    ]);
  });

  it("skip the run without charging while the codes can't be read", async () => {
    await checkAlerts();
    shareExtracto("new");
    readCodes.mockResolvedValue({ status: "unavailable" });

    expect(await checkAlerts()).toEqual({ status: "homes_unavailable" });
    expect(fake.rows("alertDigest")).toHaveLength(1);
    expect(await getBalance("renter")).toBe(2);
  });
});

describe("match alerts with a search to buy", () => {
  beforeEach(() => {
    fake.rows("search")[0]!.needs = buying;
    fake.rows("alertSetting")[0]!.monthlyCredits = 5;
  });

  it("send each fitting home for sale once, for 1 credit", async () => {
    sell(["s1", "s2", "s3", "s4", "s5", "s6", "s7"]);

    expect(await checkAlerts()).toEqual(checked("sent"));
    expect(await checkAlerts()).toEqual(checked("no_match"));

    expect(fake.rows("alertedHome").map(({ homeId }) => homeId)).toEqual(
      [1, 2, 3, 4, 5, 6, 7].map((n) => `extracto-sales/s${n}`),
    );
    expect(await getBalance("renter")).toBe(2);
    expect(readSales).toHaveBeenCalledWith({ use: "paid" });
  });

  it("never send a home for sale again under its new code", async () => {
    sell(["s1"]);
    expect(await checkAlerts()).toEqual(checked("sent"));
    sell(["s2"]);
    readCodes.mockImplementation(joinedHomes({ s1: "s2" }));

    expect(await checkAlerts()).toEqual(checked("no_match"));
    expect(await getBalance("renter")).toBe(2);
  });

  it("stop sending rentals once the search switches to buying", async () => {
    fake.rows("search")[0]!.needs = needs;
    expect(await checkAlerts()).toEqual(checked("sent"));
    fake.rows("search")[0]!.needs = buying;
    share(["a", "new-rental"]);

    expect(await checkAlerts()).toEqual(checked("no_match"));
    expect(fake.rows("alertDigest")).toHaveLength(1);
  });

  it("stop the run without charging when the sales can't be read", async () => {
    sell([], true);
    const balance = await getBalance("renter");

    expect(await checkAlerts()).toEqual({ status: "homes_unavailable" });
    expect(fake.rows("alertDigest")).toEqual([]);
    expect(await getBalance("renter")).toBe(balance);
  });
});
