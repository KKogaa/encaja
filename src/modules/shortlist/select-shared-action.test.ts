import { beforeEach, describe, expect, it, vi } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Needs } from "@/modules/needs/schema";
import { selectSharedAction } from "./actions";

const { readShared, readPhotos } = vi.hoisted(() => ({
  readShared: vi.fn(),
  readPhotos: vi.fn(),
}));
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
  districts: { slugs: ["nowhere", "lince"], priority: "must" },
};

function home(sourceId: string, amount: number, lastSeenAt: Date | null) {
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
    lastSeenAt,
  };
}

const seen = new Date("2026-12-20T15:00:00Z");
const imported = home("test-agency", 2000, null);
const extractos = [
  home("extracto", 1500, seen),
  { ...home("extracto", 1400, seen), code: "B" },
  { ...home("extracto", 9000, seen), code: "C" },
];

function photo(code: string, position: number) {
  return {
    code,
    position,
    id: `${position}`.padStart(16, "0"),
    url: `https://pictures.invented.example/${code}/${position}.jpg`,
    source: "invented.example",
    copy_id: "0123456789abcdef".repeat(2),
  };
}

describe("selectSharedAction", () => {
  beforeEach(() => {
    readShared.mockReset().mockResolvedValue({
      listings: [imported],
      extractoUnavailable: false,
    });
    readPhotos.mockReset().mockResolvedValue({ status: "off" });
  });

  it("returns the shared homes that fit a visitor's needs", async () => {
    await expect(selectSharedAction(needs)).resolves.toMatchObject({
      homes: [{ id: "test-agency/A" }],
      leftOut: { total: 0 },
      extractoUnavailable: false,
    });
    expect(readShared).toHaveBeenCalledExactlyOnceWith({
      use: "free",
      rooms: false,
    });
    expect(readPhotos).not.toHaveBeenCalled();
  });

  it.each(["room", "either"] as const)(
    "asks for the rooms too in a search for %s",
    async (homeKind) => {
      await selectSharedAction({ ...needs, homeKind });

      expect(readShared).toHaveBeenCalledExactlyOnceWith({
        use: "free",
        rooms: true,
      });
    },
  );

  it("chooses among extracto's homes and the imported ones", async () => {
    readShared.mockResolvedValue({
      listings: [
        imported,
        home("extracto", 1500, seen),
        { ...home("extracto", 9000, seen), code: "B" },
      ],
      extractoUnavailable: false,
    });

    const { homes, leftOut } = await selectSharedAction(needs);

    expect(homes.map(({ id, lastSeenAt }) => [id, lastSeenAt])).toEqual([
      ["test-agency/A", undefined],
      ["extracto/A", seen],
    ]);
    expect(leftOut.total).toBe(1);
  });

  it("returns the other homes and says when extracto's are missing", async () => {
    readShared.mockResolvedValue({
      listings: [imported],
      extractoUnavailable: true,
    });

    await expect(selectSharedAction(needs)).resolves.toMatchObject({
      homes: [{ id: "test-agency/A" }],
      extractoUnavailable: true,
    });
  });

  it("adds the first photo and the count, never the site's address", async () => {
    readShared.mockResolvedValue({
      listings: extractos,
      extractoUnavailable: false,
    });
    readPhotos.mockResolvedValue({
      status: "read",
      photos: [photo("A", 1), photo("A", 2)],
    });

    const { homes } = await selectSharedAction(needs);

    expect(homes.map(({ id, photos }) => [id, photos])).toEqual([
      [
        "extracto/A",
        {
          first: "/fotos/A/0000000000000001",
          rest: ["/fotos/A/0000000000000002"],
          total: 2,
        },
      ],
      ["extracto/B", undefined],
    ]);
    expect(JSON.stringify(homes)).not.toContain("invented.example");
    expect(readPhotos).toHaveBeenCalledExactlyOnceWith(["A", "B"]);
  });

  it("shows a repeated photo once, and at most 50", async () => {
    const photos = Array.from({ length: 51 }, (_, index) =>
      photo("A", index + 1),
    );
    readShared.mockResolvedValue({
      listings: extractos,
      extractoUnavailable: false,
    });
    readPhotos.mockResolvedValue({
      status: "read",
      photos: [photos[0]!, ...photos],
    });

    const { homes } = await selectSharedAction(needs);

    const shown = homes[0]!.photos!;
    expect(shown.total).toBe(50);
    expect(new Set([shown.first, ...shown.rest!]).size).toBe(50);
  });

  it("adds the name of a site that asked for it", async () => {
    vi.stubEnv(
      "EXTRACTO_PHOTO_HOSTS",
      "pictures.invented.example=Portal de Prueba",
    );
    readShared.mockResolvedValue({
      listings: extractos,
      extractoUnavailable: false,
    });
    readPhotos.mockResolvedValue({ status: "read", photos: [photo("A", 1)] });

    const { homes } = await selectSharedAction(needs);

    expect(homes[0]).toMatchObject({ photos: { site: "Portal de Prueba" } });
    vi.unstubAllEnvs();
  });

  it.each([
    { status: "off" },
    { status: "unavailable" },
    { status: "read", photos: [] },
    { status: "read", photos: [photo("not a code", 1)] },
  ])("returns the same homes in the same order with %o", async (photos) => {
    readShared.mockResolvedValue({
      listings: extractos,
      extractoUnavailable: false,
    });
    readPhotos.mockResolvedValue(photos);

    const { homes, leftOut } = await selectSharedAction(needs);

    expect(homes.map(({ id }) => id)).toEqual(["extracto/A", "extracto/B"]);
    expect(homes.every((home) => !("photos" in home))).toBe(true);
    expect(leftOut.total).toBe(1);
  });

  it("refuses other input without repeating it, and reads nothing", async () => {
    const error = await selectSharedAction({
      ...needs,
      "a private note": true,
    }).catch((thrown: unknown) => thrown);

    expect(error).toEqual(new Error("The needs are not valid"));
    expect(readShared).not.toHaveBeenCalled();
  });
});
