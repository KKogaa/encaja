// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getBalance } from "@/modules/credits/data";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Needs } from "@/modules/needs/schema";
import { requestFor } from "@/modules/shortlist/own-shortlist";
import { fakeDb } from "../../../tests/fake-db";
import { getOwnComparison, openOwnComparison } from "./own-comparison";

const fake = fakeDb();
const { readShared, readPhotos } = vi.hoisted(() => ({
  readShared: vi.fn(),
  readPhotos: vi.fn(),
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
