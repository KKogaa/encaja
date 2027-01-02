// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import { fakeDb } from "../../../tests/fake-db";
import { joinedHomes } from "../../../tests/joined-homes";
import { getOwnAlerts } from "./data";

const fake = fakeDb();
const { listings, readPhotos } = vi.hoisted(() => ({
  listings: vi.fn(),
  readPhotos: vi.fn(),
}));
const readCodes = vi.hoisted(() => vi.fn());
vi.mock("@/modules/extracto-homes/codes", () => ({
  readCurrentCodes: readCodes,
}));
const readSales = vi.hoisted(() => vi.fn());
vi.mock("@/modules/extracto-homes/sales", () => ({
  getActiveExtractoSales: readSales,
}));
const readAdverts = vi.hoisted(() => vi.fn(async () => [] as object[]));
vi.mock("@/modules/extracto-homes/adverts", () => ({
  readHomeAdverts: readAdverts,
}));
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
  getExtractoPhotos: readPhotos,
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
  readCodes.mockReset().mockImplementation(joinedHomes());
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

  it("reads the photos of every alert's homes at once", async () => {
    fake.insert("alertDigest", {
      ownerId: "renter",
      needs,
      homes: { create: [{ ownerId: "renter", homeId: "extracto/y" }] },
    });
    listings.mockResolvedValue({
      listings: ["x", "y"].map((code) => ({
        ...partnerHome,
        sourceId: "extracto",
        code,
      })),
      extractoUnavailable: false,
    });
    readPhotos.mockResolvedValue({
      status: "read",
      photos: [{ code: "y", position: 1, id: "0123456789abcdef" }],
    });

    const { digests } = await getOwnAlerts("renter");

    const shown = digests.flatMap(({ matches }) =>
      matches.map(({ listing }) => listing),
    );
    expect(shown).toHaveLength(2);
    expect(shown).toContainEqual(
      expect.objectContaining({
        id: "extracto/y",
        photos: { first: "/fotos/y/0123456789abcdef", total: 1 },
      }),
    );
    expect(shown.filter((home) => "photos" in home)).toHaveLength(1);
    expect(readPhotos).toHaveBeenCalledOnce();
  });

  it("reads the photos of the first 50 homes and still shows the others", async () => {
    const codes = Array.from({ length: 60 }, (_, index) => `home-${index}`);
    fake.insert("alertDigest", {
      ownerId: "long",
      needs,
      homes: {
        create: codes.map((code) => ({
          ownerId: "long",
          homeId: `extracto/${code}`,
        })),
      },
    });
    listings.mockResolvedValue({
      listings: codes.map((code) => ({
        ...partnerHome,
        sourceId: "extracto",
        code,
      })),
      extractoUnavailable: false,
    });
    readPhotos.mockClear().mockResolvedValue({ status: "read", photos: [] });

    const { digests } = await getOwnAlerts("long");

    const shown = digests.flatMap(({ matches }) =>
      matches.map(({ listing }) => listing.id),
    );
    expect(shown).toHaveLength(60);
    const [[read]] = readPhotos.mock.calls as [[string[]]];
    expect(read.map((code) => `extracto/${code}`)).toEqual(shown.slice(0, 50));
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

  it("shows a joined home once, by its current code", async () => {
    fake.insert("alertDigest", {
      ownerId: "joined",
      needs,
      homes: {
        create: ["extracto/old", "extracto/new"].map((homeId) => ({
          ownerId: "joined",
          homeId,
        })),
      },
    });
    listings.mockResolvedValue({
      listings: [{ ...partnerHome, sourceId: "extracto", code: "new" }],
      extractoUnavailable: false,
    });
    readPhotos.mockResolvedValue({ status: "off" });
    readCodes.mockImplementation(joinedHomes({ old: "new" }));

    const { digests } = await getOwnAlerts("joined");

    expect(digests).toMatchObject([
      {
        matches: [{ listing: { id: "extracto/new" } }],
        hidden: 0,
        notLoaded: 0,
      },
    ]);
  });

  it("lists every advert of a rental", async () => {
    listings.mockResolvedValue({
      listings: [
        {
          ...partnerHome,
          sourceId: "extracto",
          code: "x",
          url: "https://uno.example/aviso/1",
        },
      ],
      extractoUnavailable: false,
    });
    readPhotos.mockResolvedValue({ status: "off" });
    readAdverts.mockResolvedValue(
      ["uno", "dos"].map((name) => ({
        code: "x",
        site: `${name}.example`,
        url: `https://${name}.example/aviso/1`,
        price: null,
      })),
    );

    const { digests } = await getOwnAlerts("renter");

    expect(digests[0]!.matches[0]!.listing.source).toMatchObject({
      adverts: [{ site: "uno.example" }, { site: "dos.example" }],
    });
  });

  it("counts a home as not loaded, not gone, while the codes can't be read", async () => {
    listings.mockResolvedValue({
      listings: [partnerHome],
      extractoUnavailable: false,
    });
    readCodes.mockResolvedValue({ status: "unavailable" });

    const { digests } = await getOwnAlerts("renter");

    expect(digests).toMatchObject([
      { matches: [{ listing: { id: "partner/a" } }], hidden: 1, notLoaded: 1 },
    ]);
  });

  it("loads rooms and shows a saved room alert", async () => {
    fake.reset();
    fake.insert("alertDigest", {
      ownerId: "room-seeker",
      needs: { ...needs, homeKind: "room" },
      homes: {
        create: [{ ownerId: "room-seeker", homeId: "extracto/r-1" }],
      },
    });
    listings.mockClear().mockResolvedValue({
      listings: [
        {
          ...partnerHome,
          sourceId: "extracto",
          code: "r-1",
          facts: { ...partnerHome.facts, homeKind: "private_room" },
        },
      ],
      extractoUnavailable: false,
    });
    readPhotos.mockClear().mockResolvedValue({ status: "read", photos: [] });

    const { digests } = await getOwnAlerts("room-seeker");

    expect(listings).toHaveBeenCalledExactlyOnceWith({
      use: "paid",
      rooms: true,
    });
    expect(digests).toMatchObject([
      {
        matches: [
          {
            listing: {
              id: "extracto/r-1",
              facts: { homeKind: "private_room" },
            },
          },
        ],
        hidden: 0,
        notLoaded: 0,
      },
    ]);
  });

  it("hides saved digest homes whose kind no longer fits the digest needs", async () => {
    fake.reset();
    fake.insert("alertDigest", {
      ownerId: "home-seeker",
      needs,
      homes: {
        create: [{ ownerId: "home-seeker", homeId: "extracto/r-1" }],
      },
    });
    fake.insert("alertDigest", {
      ownerId: "room-seeker",
      needs: { ...needs, homeKind: "room" },
      homes: {
        create: [{ ownerId: "room-seeker", homeId: "extracto/h-1" }],
      },
    });
    listings.mockClear().mockResolvedValue({
      listings: [
        {
          ...partnerHome,
          sourceId: "extracto",
          code: "r-1",
          facts: { ...partnerHome.facts, homeKind: "private_room" },
        },
        {
          ...partnerHome,
          sourceId: "extracto",
          code: "h-1",
          facts: { ...partnerHome.facts, homeKind: "whole_home" },
        },
      ],
      extractoUnavailable: false,
    });
    readPhotos.mockClear().mockResolvedValue({ status: "read", photos: [] });

    const [homeAlerts, roomAlerts] = await Promise.all([
      getOwnAlerts("home-seeker"),
      getOwnAlerts("room-seeker"),
    ]);

    expect(homeAlerts.digests).toMatchObject([
      { matches: [], hidden: 1, notLoaded: 0 },
    ]);
    expect(roomAlerts.digests).toMatchObject([
      { matches: [], hidden: 1, notLoaded: 0 },
    ]);
  });
});

describe("getOwnAlerts for homes for sale", () => {
  const buying = {
    operation: "buy",
    budget: { maxTotal: 500000, currency: "PEN", priority: "must" },
    districts: { slugs: ["lince"], priority: "must" },
  };
  const sale = {
    code: "s1",
    url: null,
    facts: {
      propertyType: "apartment",
      salePrice: { amount: 400000, currency: "PEN" },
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

  beforeEach(() => {
    fake.reset();
    listings.mockResolvedValue({ listings: [], extractoUnavailable: false });
    fake.insert("alertDigest", {
      ownerId: "buyer",
      needs: buying,
      homes: {
        create: [{ ownerId: "buyer", homeId: "extracto-sales/s1" }],
      },
    });
  });

  it.each([
    ["shows the sent home with its total price", [sale], false, 1, 0],
    ["counts the home as not loaded when sales can't be read", [], true, 0, 1],
  ])("%s", async (_, homes, salesUnavailable, shown, notLoaded) => {
    readSales.mockResolvedValue({
      homes,
      salesUnavailable,
      source: { name: "Partner" },
    });

    const alerts = await getOwnAlerts("buyer");

    expect(alerts.salesUnavailable).toBe(salesUnavailable);
    expect(alerts.digests[0]).toMatchObject({
      operation: "buy",
      hidden: 0,
      notLoaded,
    });
    expect(alerts.digests[0]!.matches).toHaveLength(shown);
  });

  it("lists every advert of a home for sale", async () => {
    readSales.mockResolvedValue({
      homes: [{ ...sale, url: "https://uno.example/aviso/1" }],
      salesUnavailable: false,
      source: { name: "Partner" },
    });
    readAdverts.mockResolvedValue(
      ["uno", "dos"].map((name) => ({
        code: "s1",
        site: `${name}.example`,
        url: `https://${name}.example/${"aviso"}/1`,
        price: null,
      })),
    );

    const { digests } = await getOwnAlerts("buyer");

    expect(digests[0]!.matches[0]!.listing.source).toMatchObject({
      adverts: [{ site: "uno.example" }, { site: "dos.example" }],
    });
  });

  it("says sales weren't loaded when one is missing and the codes can't be read", async () => {
    readSales.mockResolvedValue({
      homes: [{ ...sale, code: "s2" }],
      salesUnavailable: false,
      source: { name: "Partner" },
    });
    readCodes.mockResolvedValue({ status: "unavailable" });

    expect(await getOwnAlerts("buyer")).toMatchObject({
      salesUnavailable: true,
      digests: [{ matches: [], hidden: 0, notLoaded: 1 }],
    });
  });
});
