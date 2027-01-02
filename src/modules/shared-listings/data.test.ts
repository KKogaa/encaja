// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { inWriteTransaction } from "@/server/write-transaction";
import { fakeDb } from "../../../tests/fake-db";
import { nothingStated } from "@/modules/listings/correct-facts";
import {
  getActiveSharedListings,
  getSharedHomesByIds,
  recordSource,
  saveSharedListings,
} from "./data";
import type { SharedUse } from "./schema";

const fake = fakeDb();
const { extracto, extractoRooms } = vi.hoisted(() => ({
  extracto: vi.fn(),
  extractoRooms: vi.fn(),
}));
vi.mock("@/modules/extracto-homes/data", () => ({
  readExtractoHomes: extracto,
  readExtractoRooms: extractoRooms,
}));
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/write-transaction", { spy: true });

const source = {
  id: "invented-homes",
  name: "Invented Homes",
  evidence: "Invented agreement",
  grantedOn: "2026-12-01",
  allowPhotos: false,
  allowPaidUse: false,
  allowAssistant: false,
};

const seen = new Date("2026-12-20T15:00:00Z");

function permit(id: string, permission: object = {}) {
  fake.insert("listingSource", { ...source, id, ...permission });
}

async function shownIds(use: SharedUse) {
  const { listings } = await getActiveSharedListings({ use });
  return listings.map(({ sourceId, code }) => `${sourceId}/${code}`);
}

beforeEach(() => {
  fake.reset();
  fake.insert("district", { slug: "jesus-maria", name: "Jesús María" });
  extracto.mockReset().mockResolvedValue({
    status: "read",
    homes: [
      {
        code: "X-1",
        facts: { ...nothingStated, district: "jesus maria" },
        url: "https://example.com/x-1",
        lastSeenAt: seen,
      },
    ],
  });
  extractoRooms.mockReset().mockResolvedValue({
    status: "read",
    homes: [
      {
        code: "R-1",
        facts: { ...nothingStated, homeKind: "private_room" },
        url: null,
        lastSeenAt: seen,
      },
    ],
  });
});

describe("recordSource", () => {
  it("looks for the source and creates it behind the write lock", async () => {
    vi.mocked(inWriteTransaction).mockClear();

    await recordSource(source);

    expect(inWriteTransaction).toHaveBeenCalledOnce();
  });

  it("records a source once and keeps the first permission", async () => {
    expect(await recordSource(source)).toBe("recorded");
    expect(await recordSource({ ...source, allowPaidUse: true })).toBe(
      "exists",
    );

    expect(fake.rows("listingSource")).toMatchObject([
      { id: source.id, allowPaidUse: false },
    ]);
  });
});

describe("getActiveSharedListings", () => {
  it.each([
    ["shows", "without an end date", {}, 1],
    ["shows", "that ends later", { expiresOn: new Date("2999-01-01") }, 1],
    ["hides", "that ended", { expiresOn: new Date("2026-01-01") }, 0],
    ["hides", "withdrawn", { withdrawnAt: new Date("2026-01-01") }, 0],
  ])("%s the homes of a permission %s", async (_, __, permission, shown) => {
    fake.insert("listingSource", { ...source, ...permission });
    await saveSharedListings(source.id, [
      { code: "A", facts: nothingStated, url: null },
    ]);

    expect(await shownIds("free")).toHaveLength(shown);
  });

  it("never shows stored rows of the sales source to renters", async () => {
    permit("extracto-sales");
    await saveSharedListings("extracto-sales", [
      { code: "A", facts: nothingStated, url: null },
    ]);

    const { listings } = await getActiveSharedListings({ use: "free" });

    expect(listings).toEqual([]);
  });

  it("shows extracto's homes with the imported ones", async () => {
    permit(source.id);
    permit("extracto", { name: "Extracto de Prueba", allowPhotos: true });
    await saveSharedListings(source.id, [
      { code: "A", facts: nothingStated, url: null },
    ]);

    const { listings, extractoUnavailable } = await getActiveSharedListings({
      use: "free",
    });

    expect(extractoUnavailable).toBe(false);
    expect(listings).toEqual([
      expect.objectContaining({ code: "A", lastSeenAt: null }),
      {
        sourceId: "extracto",
        code: "X-1",
        facts: { ...nothingStated, district: "Jesús María" },
        url: "https://example.com/x-1",
        importedAt: null,
        lastSeenAt: seen,
        source: {
          name: "Extracto de Prueba",
          allows: { photos: true, paidUse: false, assistant: false },
        },
      },
    ]);
  });

  it("spells extracto's districts as covered, in homes and rooms", async () => {
    permit("extracto");
    fake.insert("district", { slug: "brena", name: "Breña" });
    const read = (...districts: string[]) => ({
      status: "read",
      homes: districts.map((district) => ({
        code: district,
        facts: { ...nothingStated, district },
        url: null,
        lastSeenAt: seen,
      })),
    });
    extracto.mockResolvedValue(read("breña", "Villa Inventada"));
    extractoRooms.mockResolvedValue(read("Jesus maria", "brena inventada"));

    const { listings } = await getActiveSharedListings({
      use: "free",
      rooms: true,
    });

    expect(listings.map(({ facts }) => facts.district)).toEqual([
      "Breña",
      "Villa Inventada",
      "Jesús María",
      "brena inventada",
    ]);
  });

  it("doesn't take an empty read for a failed one", async () => {
    permit("extracto");
    extracto.mockResolvedValue({ status: "read", homes: [] });

    expect(await getActiveSharedListings({ use: "free" })).toEqual({
      listings: [],
      extractoUnavailable: false,
    });
  });

  it.each([
    ["missing", undefined],
    ["ended", { expiresOn: new Date("2026-01-01") }],
    ["withdrawn", { withdrawnAt: new Date("2026-01-01") }],
  ])("doesn't read extracto when its permission is %s", async (_, ended) => {
    if (ended) permit("extracto", ended);

    expect(await getActiveSharedListings({ use: "free" })).toEqual({
      listings: [],
      extractoUnavailable: false,
    });
    expect(extracto).not.toHaveBeenCalled();
  });

  const everyUse = ["free", "paid", "assistant"] as const;
  it.each([
    [false, false, ["free"]],
    [true, false, ["free", "paid"]],
    [false, true, ["free"]],
    [true, true, ["free", "paid", "assistant"]],
  ])(
    "keeps both kinds of home to the allowed uses (paid %s, assistant %s)",
    async (allowPaidUse, allowAssistant, allowed) => {
      permit(source.id, { allowPaidUse, allowAssistant });
      permit("extracto", { allowPaidUse, allowAssistant });
      await saveSharedListings(source.id, [
        { code: "A", facts: nothingStated, url: null },
      ]);

      const shown = await Promise.all(everyUse.map(shownIds));

      expect(shown).toEqual(
        everyUse.map((use) =>
          allowed.includes(use) ? ["invented-homes/A", "extracto/X-1"] : [],
        ),
      );
      expect(extracto).toHaveBeenCalledTimes(allowed.length);
    },
  );

  it.each([
    ["read", ["invented-homes/A", "extracto/X-1"], false],
    ["unavailable", ["invented-homes/A"], true],
    ["not-connected", ["invented-homes/A"], false],
  ])(
    "leaves out stored extracto homes when the read is %s",
    async (status, shown, extractoUnavailable) => {
      permit(source.id);
      permit("extracto");
      await saveSharedListings(source.id, [
        { code: "A", facts: nothingStated, url: null },
      ]);
      await saveSharedListings("extracto", [
        { code: "OLD", facts: nothingStated, url: null },
      ]);
      if (status !== "read") extracto.mockResolvedValue({ status });

      const result = await getActiveSharedListings({ use: "free" });

      expect(result.extractoUnavailable).toBe(extractoUnavailable);
      expect(await shownIds("free")).toEqual(shown);
    },
  );
});

describe("getActiveSharedListings with rooms", () => {
  async function read(rooms?: boolean) {
    const { listings, extractoUnavailable } = await getActiveSharedListings({
      use: "free",
      rooms,
    });
    return { codes: listings.map(({ code }) => code), extractoUnavailable };
  }

  it("never reads the rooms when they aren't asked for", async () => {
    permit("extracto");
    extractoRooms.mockResolvedValue({ status: "unavailable" });
    const homes = { codes: ["X-1"], extractoUnavailable: false };

    expect(await read()).toEqual(homes);
    expect(await read(false)).toEqual(homes);
    expect(extractoRooms).not.toHaveBeenCalled();
  });

  it("adds the rooms to the homes when they are asked for", async () => {
    permit("extracto");

    expect(await read(true)).toEqual({
      codes: ["X-1", "R-1"],
      extractoUnavailable: false,
    });
  });

  it.each([
    ["rooms", extractoRooms, ["X-1"]],
    ["homes", extracto, ["R-1"]],
  ])("says so when only the %s can't be read", async (_, failed, codes) => {
    permit("extracto");
    failed.mockResolvedValue({ status: "unavailable" });

    expect(await read(true)).toEqual({ codes, extractoUnavailable: true });
  });

  it("reads no rooms without a permission", async () => {
    await read(true);

    expect(extractoRooms).not.toHaveBeenCalled();
  });
});

describe("getSharedHomesByIds", () => {
  it("reads only requested partner sources and extracto codes with free use", async () => {
    permit(source.id, { allowPaidUse: false });
    permit("unused-source");
    permit("extracto", { name: "Extracto de Prueba" });
    await saveSharedListings(source.id, [
      { code: "A", facts: nothingStated, url: null },
      { code: "B", facts: nothingStated, url: null },
    ]);
    await saveSharedListings("unused-source", [
      { code: "U", facts: nothingStated, url: null },
    ]);

    const result = await getSharedHomesByIds({
      use: "free",
      ids: [`${source.id}/A`, "extracto/X-1", "extracto/R-1"],
    });

    expect(
      result.listings.map(({ sourceId, code }) => `${sourceId}/${code}`),
    ).toEqual([`${source.id}/A`, "extracto/X-1", "extracto/R-1"]);
    expect(result.invalidIds).toEqual([]);
    expect(result.unavailableIds).toEqual([]);
    expect(extracto).toHaveBeenCalledWith(["X-1", "R-1"]);
    expect(extractoRooms).toHaveBeenCalledWith(["X-1", "R-1"]);
  });

  it("treats missing or withdrawn extracto permission as gone, not unavailable", async () => {
    const result = await getSharedHomesByIds({
      use: "free",
      ids: ["extracto/X-1"],
    });

    expect(result).toEqual({
      listings: [],
      invalidIds: [],
      unavailableIds: [],
    });
    expect(extracto).not.toHaveBeenCalled();
  });

  it.each(["unavailable", "not-connected"] as const)(
    "marks missing extracto codes as unavailable when extracto is %s",
    async (status) => {
      permit("extracto");
      extractoRooms.mockResolvedValue({ status });

      const result = await getSharedHomesByIds({
        use: "free",
        ids: ["extracto/X-1", "extracto/R-1"],
      });

      expect(result.listings.map(({ code }) => code)).toEqual(["X-1"]);
      expect(result.unavailableIds).toEqual(["extracto/R-1"]);
      expect(result.invalidIds).toEqual([]);
    },
  );

  it("reports invalid rows from extracto and partner sources", async () => {
    permit(source.id);
    permit("extracto");
    fake.insert("sharedListing", {
      sourceId: source.id,
      code: "BAD",
      facts: { rent: "not-an-object" },
      sourceUrl: null,
      importedAt: new Date(),
    });
    extracto.mockResolvedValue({
      status: "read",
      homes: [],
      invalidCodes: ["EX-BAD"],
    });
    extractoRooms.mockResolvedValue({
      status: "read",
      homes: [],
      invalidCodes: [],
    });

    const result = await getSharedHomesByIds({
      use: "free",
      ids: [`${source.id}/BAD`, "extracto/EX-BAD"],
    });

    expect(result.listings).toEqual([]);
    expect(result.unavailableIds).toEqual([]);
    expect(result.invalidIds).toEqual([`${source.id}/BAD`, "extracto/EX-BAD"]);
  });
});

describe("saveSharedListings", () => {
  const listing = (code: string, areaM2: number) => ({
    code,
    facts: { ...nothingStated, areaM2 },
    url: null,
  });
  const saved = () =>
    fake
      .rows("sharedListing")
      .map(({ sourceId, code, facts }) => [
        sourceId,
        code,
        (facts as { areaM2: number }).areaM2,
      ]);

  it("replaces the file's homes and keeps the others", async () => {
    await saveSharedListings("other-homes", [listing("A", 40)]);
    await saveSharedListings(source.id, [listing("A", 50), listing("B", 60)]);

    await saveSharedListings(source.id, [listing("B", 65), listing("C", 70)]);

    expect(saved()).toEqual([
      ["other-homes", "A", 40],
      [source.id, "A", 50],
      [source.id, "B", 65],
      [source.id, "C", 70],
    ]);
  });
});
