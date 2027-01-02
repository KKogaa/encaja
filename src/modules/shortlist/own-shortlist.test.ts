// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getBalance } from "@/modules/credits/data";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Needs } from "@/modules/needs/schema";
import { fakeDb } from "../../../tests/fake-db";
import {
  getOwnShortlist,
  openOwnShortlist,
  openShortlistFor,
  requestFor,
} from "./own-shortlist";

const fake = fakeDb();
const { readShared, readPhotos, readSales } = vi.hoisted(() => ({
  readSales: vi.fn(),
  readShared: vi.fn(),
  readPhotos: vi.fn(),
}));
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ hasVerifiedEmail: async () => true }));
vi.mock("@/modules/shared-listings/data", () => ({
  getActiveSharedListings: readShared,
  getExtractoPhotos: readPhotos,
}));
vi.mock("@/modules/extracto-homes/sales", () => ({
  getActiveExtractoSales: readSales,
}));
vi.mock("@/modules/districts/data", () => ({
  listDistricts: async () => [{ slug: "lince", name: "Lince" }],
}));
vi.mock("@/modules/exchange-rate/data", () => ({
  latestExchangeRate: async () => null,
}));

const needs: Needs = {
  budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};

function home(sourceId: string, amount = 2000) {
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
    lastSeenAt: null,
  };
}

function share(listings: object[], extractoUnavailable = false) {
  readShared.mockResolvedValue({ listings, extractoUnavailable });
}

beforeEach(() => {
  fake.reset();
  fake.insert("search", { ownerId: "renter", needs });
  readShared.mockReset();
  readPhotos.mockReset().mockResolvedValue({ status: "off" });
  share([home("test-agency"), home("extracto")]);
});

describe("openOwnShortlist", () => {
  it("charges once for a list with extracto's homes", async () => {
    const opened = await openOwnShortlist("renter", true);
    await openOwnShortlist("renter", true);

    expect(opened).toMatchObject({
      status: "delivered",
      result: {
        result: {
          matches: [
            { listing: { id: "test-agency/A" } },
            { listing: { id: "extracto/A" } },
          ],
        },
      },
    });
    expect(await getBalance("renter")).toBe(2);
    expect(readShared).toHaveBeenCalledWith({ use: "paid", rooms: false });
  });

  it("neither charges nor reserves while extracto's homes are missing", async () => {
    share([home("test-agency")], true);

    expect(await openOwnShortlist("renter", true)).toEqual({
      status: "homes_unavailable",
    });
    expect(await getBalance("renter")).toBe(3);
    expect(fake.rows("creditReservation")).toEqual([]);
    expect(fake.rows("creditResult")).toEqual([]);
  });

  it("keeps the free adjustment for when extracto's homes are back", async () => {
    await openOwnShortlist("renter", true);
    const adjusted = {
      ...needs,
      budget: { ...needs.budget, maxMonthly: 2500 },
    };
    fake.rows("search")[0]!.needs = adjusted;
    share([home("test-agency")], true);
    const free = async () =>
      (await getOwnShortlist("renter")).credits.freeRefinements;
    const before = await free();

    await openOwnShortlist("renter", false);
    expect(await free()).toBe(before);

    share([home("test-agency"), home("extracto")]);
    expect(await openOwnShortlist("renter", false)).toMatchObject({
      status: "delivered",
    });
    expect(await free()).toBe(before - 1);
    expect(await getBalance("renter")).toBe(2);
  });

  it("charges nothing when no home fits", async () => {
    share([home("extracto", 9000)]);

    expect(await openOwnShortlist("renter", true)).toMatchObject({
      status: "no_match",
      shortlist: { result: { status: "nothing_fits", need: "budget" } },
    });
    expect(await getBalance("renter")).toBe(3);
  });

  it("charges nothing when the only home states no district", async () => {
    const unplaced = home("extracto");
    share([{ ...unplaced, facts: { ...unplaced.facts, district: null } }]);

    expect(await openOwnShortlist("renter", true)).toMatchObject({
      status: "no_match",
      shortlist: { result: { status: "nothing_fits", need: "districts" } },
    });
    expect(await getBalance("renter")).toBe(3);
  });

  it("says that nothing fits instead of asking for a credit", async () => {
    share([home("extracto", 9000)]);

    expect(await openOwnShortlist("renter", false)).toMatchObject({
      status: "no_match",
    });
  });
});

describe("requestFor", () => {
  it("keeps the request of a list paid before rooms existed", () => {
    expect(
      requestFor({ ...needs, bedrooms: { min: 2, priority: "must" } }),
    ).toBe("3615a8e91aeaca4cc070b39a5b1dde2de4aa36ec1a5af215b28961da03e5fcae");
  });

  it("tells a room search from a whole-home one", () => {
    expect(requestFor({ ...needs, homeKind: "room" })).not.toBe(
      requestFor(needs),
    );
  });
});

describe("a paid list with many homes", () => {
  it("holds up to 20 and charges no more to read it again", async () => {
    share(Array.from({ length: 25 }, (_, n) => home(`source-${n}`, 1000 + n)));

    await openOwnShortlist("renter", true);
    const { shortlist } = await getOwnShortlist("renter");

    expect(shortlist?.result).toHaveProperty("matches.length", 20);
    expect(await getBalance("renter")).toBe(2);
  });
});

describe("openShortlistFor", () => {
  it("charges for the needs it gets, not for the stored ones", async () => {
    const asked = { ...needs, budget: { ...needs.budget, maxMonthly: 2500 } };

    expect(await openShortlistFor("renter", asked, true)).toMatchObject({
      status: "delivered",
      charge: "credit",
    });
    expect(fake.rows("creditResult")).toMatchObject([
      { request: requestFor(asked) },
    ]);
  });
});

describe("getOwnShortlist", () => {
  it("shows a paid list and says when extracto's homes are missing", async () => {
    await openOwnShortlist("renter", true);
    share([home("test-agency")], true);

    expect(await getOwnShortlist("renter")).toMatchObject({
      shortlist: {
        result: { matches: [{ listing: { id: "test-agency/A" } }] },
      },
      extractoUnavailable: true,
    });
  });

  it("shows photos in a paid list and never charges for them", async () => {
    readPhotos.mockResolvedValue({
      status: "read",
      photos: [{ code: "A", position: 1, id: "0123456789abcdef" }],
    });

    expect((await getOwnShortlist("renter")).shortlist).toBeUndefined();
    await openOwnShortlist("renter", true);
    expect(readPhotos).not.toHaveBeenCalled();

    expect(await getOwnShortlist("renter")).toMatchObject({
      shortlist: {
        result: {
          matches: [
            { listing: { id: "test-agency/A" } },
            {
              listing: {
                id: "extracto/A",
                photos: { first: "/fotos/A/0123456789abcdef", total: 1 },
              },
            },
          ],
        },
      },
    });
    expect(await getBalance("renter")).toBe(2);
  });

  it("says what else there is when no room fits", async () => {
    fake.rows("search")[0]!.needs = { ...needs, homeKind: "room" };

    const { shortlist } = await getOwnShortlist("renter");

    expect(shortlist).toMatchObject({
      result: { status: "no_listings" },
      alternatives: { wholeHomes: 2, districts: [] },
    });
    expect(readShared).toHaveBeenLastCalledWith({ use: "paid", rooms: true });
  });

  it("doesn't ask for rooms in a whole-home search", async () => {
    await getOwnShortlist("renter");

    expect(readShared).toHaveBeenLastCalledWith({ use: "paid", rooms: false });
  });

  it("takes the photos out of a paid list once they aren't allowed", async () => {
    await openOwnShortlist("renter", true);

    const { shortlist } = await getOwnShortlist("renter");

    expect(shortlist?.result).toMatchObject({ status: "ranked" });
    expect(JSON.stringify(shortlist)).not.toContain("fotos");
  });
});

describe("a search to buy", () => {
  beforeEach(() => {
    fake.reset();
    fake.insert("search", {
      ownerId: "renter",
      needs: {
        operation: "buy",
        budget: { maxTotal: 150000, currency: "USD", priority: "must" },
        districts: { slugs: ["lince"], priority: "must" },
      },
    });
    readSales.mockReset().mockResolvedValue({
      homes: [sale],
      salesUnavailable: false,
      source: { name: "Fuente inventada" },
    });
  });

  it("charges once for the homes for sale and reads no rental", async () => {
    const opened = await openOwnShortlist("renter", true);
    await openOwnShortlist("renter", true);

    expect(opened).toMatchObject({
      status: "delivered",
      sales: { result: { status: "ranked" } },
    });
    expect(await getBalance("renter")).toBe(2);
    expect(readShared).not.toHaveBeenCalled();
  });

  it("ranks the renter's own sales with the others and no one else's", async () => {
    const saved = {
      facts: { ...sale.facts, district: "Lince" },
      providedByRenter: [],
      source: "pasted",
      permission: "none",
      sourceUrl: null,
    };
    fake.insert("saleListing", { ...saved, id: "mine", ownerId: "renter" });
    fake.insert("saleListing", { ...saved, id: "theirs", ownerId: "other" });

    const opened = await openOwnShortlist("renter", true);

    const shown = JSON.stringify(opened);
    expect(shown).toContain('"id":"mine"');
    expect(shown).not.toContain("theirs");
  });

  it("holds up to 20 homes for sale", async () => {
    readSales.mockResolvedValue({
      homes: Array.from({ length: 25 }, (_, n) => ({ ...sale, code: `S${n}` })),
      salesUnavailable: false,
      source: { name: "Fuente inventada" },
    });

    const opened = await openOwnShortlist("renter", true);
    const page = await getOwnShortlist("renter");

    expect(opened).toHaveProperty("sales.result.matches.length", 20);
    expect(page).toHaveProperty("sales.result.matches.length", 20);
  });

  it("charges nothing when the homes for sale can't be read", async () => {
    readSales.mockResolvedValue({
      homes: [],
      salesUnavailable: true,
      source: undefined,
    });

    expect(await openOwnShortlist("renter", true)).toEqual({
      status: "homes_unavailable",
    });
    expect(await getOwnShortlist("renter")).toMatchObject({
      salesUnavailable: true,
      sales: undefined,
    });
    expect(await getBalance("renter")).toBe(3);
  });
});

const sale = {
  code: "A",
  url: null,
  lastSeenAt: new Date(),
  facts: {
    propertyType: "apartment",
    salePrice: { amount: 145000, currency: "USD" },
    maintenance: null,
    areaM2: 85,
    builtAreaM2: 80,
    ageYears: 5,
    saleCondition: "resale",
    bedrooms: 3,
    district: "Lince",
    balcony: null,
    parking: null,
    petsAllowed: null,
    furnished: null,
    address: null,
  },
};
