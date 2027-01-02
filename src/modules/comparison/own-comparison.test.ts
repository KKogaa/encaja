// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getBalance } from "@/modules/credits/data";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Needs, PurchaseNeeds } from "@/modules/needs/schema";
import { requestFor } from "@/modules/shortlist/own-shortlist";
import { fakeDb } from "../../../tests/fake-db";
import { joinedHomes } from "../../../tests/joined-homes";
import { comparisonRequest } from "./compare-homes";
import { getOwnComparison, openOwnComparison } from "./own-comparison";

const fake = fakeDb();
const { readCodes, readShared, readPhotos, readSales } = vi.hoisted(() => ({
  readCodes: vi.fn(),
  readShared: vi.fn(),
  readPhotos: vi.fn(),
  readSales: vi.fn(),
}));
vi.mock("@/modules/extracto-homes/sales", () => ({
  getActiveExtractoSales: readSales,
}));
vi.mock("@/modules/extracto-homes/codes", () => ({
  readCurrentCodes: readCodes,
}));
const readAdverts = vi.hoisted(() => vi.fn(async () => [] as object[]));
vi.mock("@/modules/extracto-homes/adverts", () => ({
  readHomeAdverts: readAdverts,
}));
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ hasVerifiedEmail: async () => true }));
vi.mock("@/modules/shared-listings/data", () => ({
  getActiveSharedListings: readShared,
  getExtractoPhotos: readPhotos,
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

function ownFacts(amount = 2000) {
  return {
    ...nothingStated,
    rent: { amount, currency: "PEN" },
    maintenance: "included",
    district: "Lince",
  };
}

function addOwn(ownerId: string, id: string, amount = 2000) {
  fake.insert("listing", {
    id,
    ownerId,
    facts: ownFacts(amount),
    providedByRenter: [],
    source: "pasted",
    permission: "none",
    sourceUrl: null,
  });
}

function shared(sourceId: string, code: string, amount = 1800) {
  return {
    sourceId,
    code,
    facts: ownFacts(amount),
    url: null,
    source: { name: "Inmobiliaria de Prueba" },
    lastSeenAt: null,
  };
}

function share(listings: object[], extractoUnavailable = false) {
  readShared.mockResolvedValue({ listings, extractoUnavailable });
}

function payShortlist(ownerId: string) {
  const entry = fake.insert("creditEntry", {
    ownerId,
    key: `shortlist:${requestFor(needs)}`,
    amount: -1,
  });
  fake.insert("creditResult", {
    ownerId,
    kind: "shortlist",
    request: requestFor(needs),
    entryId: entry.id,
  });
}

beforeEach(() => {
  fake.reset();
  fake.insert("search", { ownerId: "renter", needs });
  addOwn("renter", "own-1", 2100);
  addOwn("renter", "own-2", 2200);
  readShared.mockReset();
  readPhotos.mockReset().mockResolvedValue({ status: "off" });
  readCodes.mockReset().mockImplementation(joinedHomes());
  share([shared("test-agency", "A"), shared("extracto", "E1")]);
});

describe("openOwnComparison", () => {
  it("charges once for an own listing and a shared home, free in any order", async () => {
    const first = await openOwnComparison("renter", {
      ids: ["own-1", "extracto/E1"],
      pay: true,
    });
    const second = await openOwnComparison("renter", {
      ids: ["extracto/E1", "own-1"],
      pay: false,
    });

    expect(first).toMatchObject({
      status: "delivered",
      charge: "credit",
      result: {
        homes: [
          { listing: { id: "own-1" } },
          { listing: { id: "extracto/E1" } },
        ],
      },
    });
    expect(second).toMatchObject({
      status: "delivered",
      result: {
        homes: [
          { listing: { id: "extracto/E1" } },
          { listing: { id: "own-1" } },
        ],
      },
    });
    expect(await getBalance("renter")).toBe(2);
    expect(readShared).toHaveBeenCalledWith({ use: "paid", rooms: true });
  });

  it("refuses a gone shared home without charging or reserving", async () => {
    share([shared("test-agency", "A")]);

    expect(
      await openOwnComparison("renter", {
        ids: ["own-1", "extracto/E1"],
        pay: true,
      }),
    ).toEqual({ status: "homes_gone", ids: ["extracto/E1"] });
    expect(await getBalance("renter")).toBe(3);
    expect(fake.rows("creditReservation")).toEqual([]);
    expect(fake.rows("creditResult")).toEqual([]);
  });

  it("treats a source without paid use as gone", async () => {
    readShared.mockImplementation(async ({ use }: { use: string }) => ({
      listings: use === "free" ? [shared("test-agency", "A")] : [],
      extractoUnavailable: false,
    }));

    expect(
      await openOwnComparison("renter", {
        ids: ["own-1", "test-agency/A"],
        pay: true,
      }),
    ).toEqual({ status: "homes_gone", ids: ["test-agency/A"] });
    expect(readShared).toHaveBeenCalledWith({ use: "paid", rooms: true });
    expect(await getBalance("renter")).toBe(3);
  });

  it("keeps an already paid comparison free when a gone home returns", async () => {
    await openOwnComparison("renter", {
      ids: ["own-1", "extracto/E1"],
      pay: true,
    });
    share([]);

    expect(
      await openOwnComparison("renter", {
        ids: ["own-1", "extracto/E1"],
        pay: false,
      }),
    ).toEqual({ status: "homes_gone", ids: ["extracto/E1"] });

    share([shared("extracto", "E1")]);
    expect(
      await openOwnComparison("renter", {
        ids: ["own-1", "extracto/E1"],
        pay: false,
      }),
    ).toMatchObject({ status: "delivered" });
    expect(await getBalance("renter")).toBe(2);
  });

  it("returns homes_unavailable without charging while extracto is down", async () => {
    share([shared("test-agency", "A")], true);

    expect(
      await openOwnComparison("renter", {
        ids: ["own-1", "extracto/E1"],
        pay: true,
      }),
    ).toEqual({ status: "homes_unavailable" });
    expect(await getBalance("renter")).toBe(3);
    expect(fake.rows("creditReservation")).toEqual([]);

    share([shared("test-agency", "A"), shared("extracto", "E1")], false);
    expect(
      await openOwnComparison("renter", {
        ids: ["own-1", "extracto/E1"],
        pay: true,
      }),
    ).toMatchObject({ status: "delivered" });
    expect(await getBalance("renter")).toBe(2);
  });

  it("compares own listings while extracto is down without reading shared homes", async () => {
    share([], true);

    expect(
      await openOwnComparison("renter", {
        ids: ["own-1", "own-2"],
        pay: true,
      }),
    ).toMatchObject({
      status: "delivered",
      result: {
        homes: [{ listing: { id: "own-1" } }, { listing: { id: "own-2" } }],
      },
    });
    expect(readShared).not.toHaveBeenCalled();
  });

  it("returns 404 for someone else's listing without charging", async () => {
    addOwn("other", "other-1");

    await expect(
      openOwnComparison("renter", { ids: ["own-1", "other-1"], pay: true }),
    ).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    expect(await getBalance("renter")).toBe(3);
  });

  it("adds first photos when available and delivers without them when unavailable", async () => {
    readPhotos.mockResolvedValue({
      status: "read",
      photos: [
        {
          code: "E1",
          position: 1,
          id: "0123456789abcdef",
          url: "https://pictures.invented.example/E1/1.jpg",
          source: "invented.example",
        },
        {
          code: "E1",
          position: 2,
          id: "fedcba9876543210",
          url: "https://pictures.invented.example/E1/2.jpg",
          source: "invented.example",
        },
      ],
    });

    const delivered = await openOwnComparison("renter", {
      ids: ["own-1", "extracto/E1"],
      pay: true,
    });
    expect(delivered).toMatchObject({
      status: "delivered",
      result: {
        homes: [
          { listing: { id: "own-1" } },
          {
            listing: {
              id: "extracto/E1",
              photos: { first: "/fotos/E1/0123456789abcdef", total: 2 },
            },
          },
        ],
      },
    });
    expect(JSON.stringify(delivered)).not.toContain("invented.example");

    readPhotos.mockResolvedValue({ status: "unavailable" });
    const withoutPhotos = await openOwnComparison("renter", {
      ids: ["own-1", "extracto/E1"],
      pay: false,
    });
    expect(withoutPhotos).toMatchObject({ status: "delivered" });
    expect(JSON.stringify(withoutPhotos)).not.toContain("fotos");
  });
});

describe("homes that extracto joined", () => {
  const pair = ["extracto/E1", "extracto/E2"];
  const open = (ids: string[], pay = true) =>
    openOwnComparison("renter", { ids, pay });
  const join = (codes: Record<string, string>) =>
    readCodes.mockImplementation(joinedHomes(codes));
  const requests = () => fake.rows("creditResult").map((row) => row.request);

  async function expectNothingSpent() {
    expect(await getBalance("renter")).toBe(3);
    expect(fake.rows("creditReservation")).toEqual([]);
    expect(fake.rows("creditResult")).toEqual([]);
  }

  beforeEach(() => {
    share([shared("extracto", "E1"), shared("extracto", "E2")]);
  });

  it.each([
    ["old", "extracto/E1"],
    ["new", "extracto/E2"],
  ])(
    "opens a paid comparison again by the %s code without a second charge",
    async (_, id) => {
      await open(["own-1", "extracto/E1"]);
      const paid = requests();
      join({ E1: "E2" });
      share([shared("extracto", "E2")]);

      expect(await open(["own-1", id])).toMatchObject({
        status: "delivered",
        result: {
          homes: [
            { listing: { id: "own-1" } },
            { listing: { id: "extracto/E2" } },
          ],
        },
      });
      expect(await getBalance("renter")).toBe(2);
      expect(requests()).toEqual(paid);
    },
  );

  it("still opens a paid comparison by its first code after the join is undone", async () => {
    await open(["own-1", "extracto/E1"]);
    join({ E1: "E2" });
    await open(["own-1", "extracto/E2"]);
    join({});

    expect(await open(["own-1", "extracto/E1"], false)).toMatchObject({
      status: "delivered",
    });
    expect(await getBalance("renter")).toBe(2);
  });

  it.each([
    ["both old ids", pair],
    ["the one home left", ["extracto/E2"]],
  ])("opens a paid pair that is now one home, asked as %s", async (_, ids) => {
    await open(pair);
    join({ E1: "E2" });
    share([shared("extracto", "E2")]);

    const opening = await open(ids);

    expect(opening).toMatchObject({ status: "delivered" });
    expect(
      "result" in opening && opening.result.homes.map((h) => h.listing.id),
    ).toEqual(["extracto/E2"]);
    expect(await getBalance("renter")).toBe(2);
    expect(requests()).toHaveLength(1);
  });

  it.each([
    ["a pair", pair],
    ["two of three", ["own-1", ...pair]],
  ])("charges nothing for %s that is now one home", async (_, ids) => {
    join({ E1: "E2" });
    share([shared("extracto", "E2")]);

    expect(await open(ids)).toEqual({ status: "same_home" });
    await expectNothingSpent();
  });

  it("charges nothing while the codes can't be read", async () => {
    readCodes.mockResolvedValue({ status: "unavailable" });

    expect(await open(pair)).toEqual({ status: "homes_unavailable" });
    await expectNothingSpent();
  });

  it.each(["own-1", "extracto/E1"])(
    "refuses one home that was never paid for: %s",
    async (id) => {
      await expect(open([id])).rejects.toThrow();
      await expectNothingSpent();
    },
  );

  it("names a gone home by the id that was asked for", async () => {
    join({ E1: "E3" });

    expect(await open(pair)).toEqual({
      status: "homes_gone",
      ids: ["extracto/E1"],
    });
    await expectNothingSpent();
  });

  it("compares own listings without reading codes", async () => {
    expect(await open(["own-1", "own-2"])).toMatchObject({
      status: "delivered",
    });
    expect(readCodes.mock.calls.flat(2)).toEqual([]);
  });

  it("offers the joined home on the page as already paid", async () => {
    await open(["own-1", "extracto/E1"]);
    join({ E1: "E2" });
    share([shared("extracto", "E2")]);

    const page = await getOwnComparison("renter");

    expect(page.homes.map(({ id }) => id)).toContain("extracto/E2");
    expect(page.credits.paid).toContain(
      comparisonRequest(["own-1", "extracto/E2"]),
    );
    expect(page.extractoUnavailable).toBe(false);
  });

  it("says on the page that homes are missing while the codes can't be read", async () => {
    await open(["own-1", "extracto/E1"]);
    readCodes.mockResolvedValue({ status: "unavailable" });

    const page = await getOwnComparison("renter");

    expect(page.extractoUnavailable).toBe(true);
    expect(page.credits.paid).toEqual(requests());
  });
});

describe("getOwnComparison", () => {
  it("hides shared homes while options are unpaid, shows them once paid, and keeps previously compared ones", async () => {
    const unpaid = await getOwnComparison("renter");
    expect(unpaid.homes.map(({ id }) => id)).toEqual(["own-2", "own-1"]);

    payShortlist("renter");
    const paid = await getOwnComparison("renter");
    expect(paid.homes.map(({ id }) => id)).toEqual([
      "own-2",
      "own-1",
      "test-agency/A",
      "extracto/E1",
    ]);

    await openOwnComparison("renter", {
      ids: ["own-1", "test-agency/A"],
      pay: true,
    });
    share([shared("test-agency", "A", 9000), shared("extracto", "E1")]);
    const afterLeaving = await getOwnComparison("renter");
    expect(afterLeaving.homes.map(({ id }) => id)).toEqual([
      "own-2",
      "own-1",
      "extracto/E1",
      "test-agency/A",
    ]);
  });
});

const buying: PurchaseNeeds = {
  operation: "buy",
  budget: { maxTotal: 150000, currency: "USD", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};

function sale(code: string, amount = 142000) {
  return {
    code,
    facts: {
      propertyType: "apartment",
      salePrice: { amount, currency: "USD" },
      maintenance: null,
      areaM2: 78,
      builtAreaM2: null,
      ageYears: null,
      saleCondition: null,
      bedrooms: 3,
      district: "Lince",
      balcony: null,
      parking: null,
      petsAllowed: null,
      furnished: null,
      address: null,
    },
    url: null,
    lastSeenAt: new Date(),
  };
}

function sell(homes: object[], salesUnavailable = false) {
  readSales.mockResolvedValue({
    homes,
    salesUnavailable,
    source: { name: "Inmobiliaria de Prueba" },
  });
}

const saleIds = ["extracto-sales/S1", "extracto-sales/S2"];

describe("comparing with a search to buy", () => {
  beforeEach(() => {
    fake.reset();
    fake.insert("search", { ownerId: "buyer", needs: buying });
    addOwn("buyer", "own-9");
    addOwn("buyer", "own-8");
    sell([sale("S1"), sale("S2", 200000)]);
  });

  it("charges once for homes for sale, one of them over budget", async () => {
    const first = await openOwnComparison("buyer", {
      ids: saleIds,
      pay: true,
    });

    expect(first).toMatchObject({
      status: "delivered",
      charge: "credit",
      result: {
        operation: "buy",
        homes: [
          { listing: { id: saleIds[0] } },
          { listing: { id: saleIds[1] } },
        ],
      },
    });
    expect(await getBalance("buyer")).toBe(2);
    expect(readSales).toHaveBeenCalledWith({ use: "paid" });
  });

  it("lists every advert of a compared home for sale", async () => {
    sell([{ ...sale("S1"), url: "https://uno.example/aviso/1" }, sale("S2")]);
    readAdverts.mockResolvedValueOnce(
      ["uno", "dos"].map((name) => ({
        code: "S1",
        site: `${name}.example`,
        url: `https://${name}.example/${"aviso"}/1`,
        price: null,
      })),
    );

    expect(
      await openOwnComparison("buyer", { ids: saleIds, pay: true }),
    ).toMatchObject({
      result: {
        homes: [
          {
            listing: {
              source: {
                adverts: [{ site: "uno.example" }, { site: "dos.example" }],
              },
            },
          },
          { listing: { id: saleIds[1] } },
        ],
      },
    });
  });

  it("opens paid homes for sale that are now one, without a second charge", async () => {
    await openOwnComparison("buyer", { ids: saleIds, pay: true });
    readCodes.mockImplementation(joinedHomes({ S2: "S1" }));
    sell([sale("S1")]);

    expect(
      await openOwnComparison("buyer", { ids: saleIds, pay: true }),
    ).toMatchObject({
      status: "delivered",
      result: { operation: "buy", homes: [{ listing: { id: saleIds[0] } }] },
    });
    expect(await getBalance("buyer")).toBe(2);
    const page = await getOwnComparison("buyer");
    expect(page.credits.paid).toContain(
      comparisonRequest(["extracto-sales/S1"]),
    );
  });

  it("charges nothing for two homes for sale that are now one", async () => {
    readCodes.mockImplementation(joinedHomes({ S2: "S1" }));

    expect(
      await openOwnComparison("buyer", { ids: saleIds, pay: true }),
    ).toEqual({ status: "same_home" });
    expect(await getBalance("buyer")).toBe(3);
  });

  it("refuses a sale mixed with a rental without charging", async () => {
    expect(
      await openOwnComparison("buyer", {
        ids: [saleIds[0], "own-9"],
        pay: true,
      }),
    ).toEqual({ status: "mixed" });
    expect(await getBalance("buyer")).toBe(3);
  });

  it("refuses a gone or unreadable home for sale without charging", async () => {
    sell([sale("S1")]);
    expect(
      await openOwnComparison("buyer", { ids: saleIds, pay: true }),
    ).toEqual({ status: "homes_gone", ids: [saleIds[1]] });

    sell([], true);
    expect(
      await openOwnComparison("buyer", { ids: saleIds, pay: true }),
    ).toEqual({ status: "homes_unavailable" });
    expect(await getBalance("buyer")).toBe(3);
  });

  it("compares saved rentals", async () => {
    expect(
      await openOwnComparison("buyer", {
        ids: ["own-9", "own-8"],
        pay: true,
      }),
    ).toMatchObject({ status: "delivered", result: { operation: "rent" } });
  });

  function addSale(ownerId: string, id: string, amount = 140000) {
    fake.insert("saleListing", {
      id,
      ownerId,
      facts: sale(id, amount).facts,
      providedByRenter: [],
      source: "pasted",
      permission: "none",
      sourceUrl: null,
    });
  }

  function payList() {
    const entry = fake.insert("creditEntry", {
      ownerId: "buyer",
      key: `shortlist:${requestFor(buying)}`,
      amount: -1,
    });
    fake.insert("creditResult", {
      ownerId: "buyer",
      kind: "shortlist",
      request: requestFor(buying),
      entryId: entry.id,
    });
  }

  const offeredSales = async () =>
    (await getOwnComparison("buyer")).sales?.homes.map(
      ({ listing }) => listing.id,
    );

  it("compares a saved sale advert with a shared one", async () => {
    addSale("buyer", "sale-1");

    expect(
      await openOwnComparison("buyer", {
        ids: ["sale-1", saleIds[0]],
        pay: true,
      }),
    ).toMatchObject({
      status: "delivered",
      result: {
        operation: "buy",
        homes: [{ listing: { id: "sale-1" } }, { listing: { id: saleIds[0] } }],
      },
    });
    expect(await getBalance("buyer")).toBe(2);
  });

  it("refuses a saved sale mixed with a rental without charging", async () => {
    addSale("buyer", "sale-1");

    expect(
      await openOwnComparison("buyer", {
        ids: ["sale-1", "own-9"],
        pay: true,
      }),
    ).toEqual({ status: "mixed" });
    expect(await getBalance("buyer")).toBe(3);
  });

  it("compares saved sales while shared sales are down", async () => {
    addSale("buyer", "sale-1");
    addSale("buyer", "sale-2");
    sell([], true);

    expect(
      await openOwnComparison("buyer", {
        ids: ["sale-1", "sale-2"],
        pay: true,
      }),
    ).toMatchObject({ status: "delivered" });
  });

  it("returns 404 for someone else's sale advert without charging", async () => {
    addSale("buyer", "sale-1");
    addSale("other", "sale-other");

    for (const id of ["own-9", "sale-1"])
      await expect(
        openOwnComparison("buyer", { ids: ["sale-other", id], pay: true }),
      ).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    expect(await getBalance("buyer")).toBe(3);
  });

  it("always offers saved sale adverts, newest first, and no one else's", async () => {
    addSale("buyer", "sale-1");
    addSale("buyer", "sale-2", 500000);
    addSale("other", "sale-other");

    expect(await offeredSales()).toEqual(["sale-2", "sale-1"]);

    payList();
    expect(await offeredSales()).toEqual(["sale-2", "sale-1", saleIds[0]]);
  });

  it("ranks shared sales together with saved ones, as the paid list does", async () => {
    for (const id of ["a", "b", "c", "d", "e"]) addSale("buyer", id, 100000);
    payList();

    expect(await offeredSales()).not.toContain(saleIds[0]);
  });

  it("offers homes for sale only once their list is paid for", async () => {
    expect((await getOwnComparison("buyer")).sales?.homes).toEqual([]);

    const entry = fake.insert("creditEntry", {
      ownerId: "buyer",
      key: `shortlist:${requestFor(buying)}`,
      amount: -1,
    });
    fake.insert("creditResult", {
      ownerId: "buyer",
      kind: "shortlist",
      request: requestFor(buying),
      entryId: entry.id,
    });

    const page = await getOwnComparison("buyer");
    expect(page.sales?.homes.map(({ listing }) => listing.id)).toEqual([
      saleIds[0],
    ]);
    expect(page.homes.map(({ id }) => id)).toHaveLength(2);
  });
});

describe("saved homes in the picker", () => {
  function save(homeId: string, day = 1) {
    fake.insert("savedHome", {
      ownerId: "renter",
      homeId,
      kind: "home",
      savedAt: new Date(Date.UTC(2026, 11, day)),
    });
  }
  const ids = (homes: { id?: string }[]) => homes.map(({ id }) => id);

  it("offers saved shared homes under their current code, newest first", async () => {
    readCodes.mockImplementation(joinedHomes({ OLD: "E1" }));
    save("extracto/OLD", 1);
    save("test-agency/A", 2);
    fake.insert("savedHome", { ownerId: "other", homeId: "extracto/X" });

    const opened = await getOwnComparison("renter");

    expect(opened.savedIds).toEqual(["test-agency/A", "extracto/E1"]);
    expect(ids(opened.homes)).toEqual([
      "own-2",
      "own-1",
      "test-agency/A",
      "extracto/E1",
    ]);
    expect(await getBalance("renter")).toBe(3);
  });

  it("doesn't offer a saved home that paid use can't read", async () => {
    share([shared("test-agency", "A")]);
    save("extracto/E1");
    save("test-agency/A", 2);

    const { homes } = await getOwnComparison("renter");

    expect(ids(homes)).toEqual(["own-2", "own-1", "test-agency/A"]);
    expect(readShared).toHaveBeenCalledWith({ use: "paid", rooms: true });
  });

  it("offers saved rentals and sales to a search to buy, without projects", async () => {
    fake.reset();
    const buying: PurchaseNeeds = {
      operation: "buy",
      budget: { maxTotal: 150000, currency: "USD", priority: "must" },
      districts: { slugs: ["lince"], priority: "must" },
    };
    fake.insert("search", { ownerId: "renter", needs: buying });
    readSales.mockReset().mockResolvedValue({
      homes: [
        {
          code: "S1",
          facts: {
            propertyType: "apartment",
            salePrice: { amount: 100000, currency: "USD" },
            maintenance: null,
            areaM2: 70,
            builtAreaM2: null,
            ageYears: null,
            saleCondition: "resale",
            bedrooms: 2,
            district: "Lince",
            balcony: null,
            parking: null,
            petsAllowed: null,
            furnished: null,
            address: null,
          },
          url: null,
          lastSeenAt: null,
        },
      ],
      salesUnavailable: false,
      source: { name: "Inmobiliaria de Prueba" },
    });
    save("extracto-sales/S1", 1);
    save("test-agency/A", 2);
    save("extracto-projects/P1", 3);

    const opened = await getOwnComparison("renter");

    expect(ids(opened.homes)).toEqual(["test-agency/A"]);
    expect(opened.sales?.homes.map(({ listing }) => listing.id)).toEqual([
      "extracto-sales/S1",
    ]);
  });
});
