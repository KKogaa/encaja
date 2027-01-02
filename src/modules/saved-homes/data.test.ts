// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import { nothingStatedForSale } from "@/modules/listings/sale-listing";
import type { SharedListing } from "@/modules/shared-listings/schema";
import { accountMark } from "@/server/account-mark";
import { fakeDb } from "../../../tests/fake-db";
import { joinedHomes } from "../../../tests/joined-homes";
import {
  moveSavedHomesAction,
  readSavedHomesAction,
  removeHomeAction,
  saveHomeAction,
  undoRemoveAction,
} from "./actions";
import { savedHomesConfig } from "./config";
import {
  getSavedHomeIds,
  getSavedHomes,
  moveSavedHomes,
  removeHome,
  saveHome,
  undoRemoveHome,
} from "./data";

const fake = fakeDb();
const mocks = vi.hoisted(() => ({
  user: vi.fn<() => Promise<{ id: string }>>(),
  readCodes: vi.fn(),
  readShared: vi.fn(),
  extras: vi.fn(),
  sales: vi.fn(),
  projects: vi.fn(),
  adverts: vi.fn(),
  photos: vi.fn(),
  revalidate: vi.fn(),
}));

vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ requireUser: () => mocks.user() }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("@/modules/extracto-homes/codes", () => ({
  readCurrentCodes: mocks.readCodes,
}));
vi.mock("@/modules/shared-listings/data", () => ({
  getSharedHomesByIds: mocks.readShared,
}));
vi.mock("@/modules/shortlist/home-photos", () => ({
  extrasFor: mocks.extras,
  projectsWithPhotos: mocks.photos,
}));
vi.mock("@/modules/extracto-homes/sales", () => ({
  getActiveExtractoSales: mocks.sales,
}));
vi.mock("@/modules/extracto-homes/projects", () => ({
  getActiveExtractoProjects: mocks.projects,
}));
vi.mock("@/modules/shortlist/home-adverts", () => ({
  advertsFor: mocks.adverts,
}));

function makeListing(
  sourceId: string,
  code: string,
  overrides: Partial<SharedListing> = {},
): SharedListing {
  return {
    sourceId,
    code,
    facts: {
      ...nothingStated,
      homeKind: "whole_home",
      district: "Lince",
      bedrooms: 2,
      areaM2: 70,
      rent: { amount: 2500, currency: "PEN" },
      maintenance: { amount: 200, currency: "PEN" },
    },
    url: `https://portal.example/${code}`,
    importedAt: null,
    lastSeenAt: new Date("2026-12-20T12:00:00Z"),
    address: "Av. Los Cedros 1480",
    source: {
      name: "Portal Ejemplo",
      allows: { photos: true, paidUse: true, assistant: false },
    },
    ...overrides,
  };
}

let availableListings: SharedListing[] = [];
let unavailableIds: string[] = [];
let invalidIds: string[] = [];

beforeEach(() => {
  fake.reset();
  availableListings = [];
  unavailableIds = [];
  invalidIds = [];
  fake.insert("district", { slug: "lince", name: "Lince" });
  fake.insert("district", { slug: "san-isidro", name: "San Isidro" });
  mocks.user.mockReset().mockResolvedValue({ id: "owner-1" });
  mocks.readCodes.mockReset().mockImplementation(joinedHomes());
  mocks.extras.mockReset().mockResolvedValue((home: unknown) => home);
  mocks.revalidate.mockReset();
  mocks.readShared
    .mockReset()
    .mockImplementation(async ({ ids }: { ids: string[] }) => {
      const wanted = new Set(ids);
      return {
        listings: availableListings.filter((item) =>
          wanted.has(`${item.sourceId}/${item.code}`),
        ),
        unavailableIds: unavailableIds.filter((id) => wanted.has(id)),
        invalidIds: invalidIds.filter((id) => wanted.has(id)),
      };
    });
});

describe("saving and reading saved homes", () => {
  it("saves live facts from the server read and lists newest first without needs", async () => {
    availableListings = [
      makeListing("extracto", "H1"),
      makeListing("extracto", "R1", {
        facts: {
          ...nothingStated,
          homeKind: "private_room",
          district: "San Isidro",
          rent: { amount: 1200, currency: "PEN" },
        },
      }),
    ];

    expect(await saveHome("owner-1", "extracto/H1")).toBe("saved");
    fake.rows("savedHome")[0]!.savedAt = new Date("2026-12-10T10:00:00Z");
    expect(await saveHome("owner-1", "extracto/R1")).toBe("saved");
    fake.rows("savedHome")[1]!.savedAt = new Date("2026-12-15T10:00:00Z");

    expect(fake.rows("savedHome")).toMatchObject([
      {
        ownerId: "owner-1",
        homeId: "extracto/H1",
        kind: "home",
        district: "lince",
        priceAmount: 2500,
        priceCurrency: "PEN",
      },
      {
        ownerId: "owner-1",
        homeId: "extracto/R1",
        kind: "room",
        district: "san-isidro",
        priceAmount: 1200,
        priceCurrency: "PEN",
      },
    ]);

    const list = await getSavedHomes("owner-1");
    expect(list.map((item) => [item.status, item.id])).toEqual([
      ["live", "extracto/R1"],
      ["live", "extracto/H1"],
    ]);
    expect(mocks.readShared).toHaveBeenLastCalledWith({
      use: "free",
      ids: ["extracto/R1", "extracto/H1"],
    });
  });

  it("shows a gone home with only kind, district and saved day, never price, link or address", async () => {
    fake.insert("savedHome", {
      ownerId: "owner-1",
      homeId: "extracto/GONE",
      kind: "room",
      district: "lince",
      priceAmount: 1800,
      priceCurrency: "PEN",
      savedAt: new Date("2026-12-12T10:00:00Z"),
    });

    const [item] = await getSavedHomes("owner-1");
    expect(item).toEqual({
      status: "gone",
      id: "extracto/GONE",
      storedIds: ["extracto/GONE"],
      savedAt: "2026-12-12T10:00:00.000Z",
      kind: "room",
      districtSlug: "lince",
      districtName: "Lince",
    });
    const text = JSON.stringify(item);
    expect(text).not.toMatch(/1800|price|url|address|photo|sharedBy/i);
  });

  it.each(["unavailable", "invalid"] as const)(
    "marks a home as not_loaded when its read is %s",
    async (kind) => {
      fake.insert("savedHome", {
        ownerId: "owner-1",
        homeId: "extracto/H1",
        kind: "home",
        district: "san-isidro",
        savedAt: new Date("2026-12-12T10:00:00Z"),
      });
      if (kind === "unavailable") unavailableIds = ["extracto/H1"];
      else invalidIds = ["extracto/H1"];

      const [item] = await getSavedHomes("owner-1");
      expect(item).toMatchObject({
        status: "not_loaded",
        id: "extracto/H1",
        kind: "home",
        districtName: "San Isidro",
      });
    },
  );

  it("refuses saving a gone or unreadable home", async () => {
    expect(await saveHome("owner-1", "extracto/MISSING")).toBe("gone");
    unavailableIds = ["extracto/DOWN"];
    expect(await saveHome("owner-1", "extracto/DOWN")).toBe("not_loaded");
    invalidIds = ["extracto/BAD"];
    expect(await saveHome("owner-1", "extracto/BAD")).toBe("not_loaded");
    expect(fake.rows("savedHome")).toEqual([]);
  });
});

describe("limit of 50 saved homes", () => {
  it("saves the 50th, refuses the 51st, and accepts saving an already saved home when full", async () => {
    for (let i = 1; i < savedHomesConfig.maxSaved; i += 1) {
      fake.insert("savedHome", {
        ownerId: "owner-1",
        homeId: `extracto/OLD-${i}`,
        kind: "home",
        district: "lince",
      });
    }
    availableListings = [
      makeListing("extracto", "H50"),
      makeListing("extracto", "H51"),
    ];

    expect(await saveHome("owner-1", "extracto/H50")).toBe("saved");
    expect(await saveHome("owner-1", "extracto/H51")).toBe("full");
    expect(await saveHome("owner-1", "extracto/H50")).toBe("saved");
    expect(fake.rows("savedHome")).toHaveLength(savedHomesConfig.maxSaved);
  });
});

describe("joined home codes (ADR 0041)", () => {
  it("finds an old code under its current id, groups joined rows, and removes both", async () => {
    fake.insert("savedHome", {
      ownerId: "owner-1",
      homeId: "extracto/A",
      kind: "home",
      district: "lince",
      savedAt: new Date("2026-12-05T10:00:00Z"),
    });
    fake.insert("savedHome", {
      ownerId: "owner-1",
      homeId: "extracto/B",
      kind: "home",
      district: "lince",
      savedAt: new Date("2026-12-10T10:00:00Z"),
    });
    availableListings = [makeListing("extracto", "C")];
    mocks.readCodes.mockImplementation(joinedHomes({ A: "C", B: "C" }));

    const list = await getSavedHomes("owner-1");
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      status: "live",
      id: "extracto/C",
      savedAt: "2026-12-05T10:00:00.000Z",
    });
    expect(await getSavedHomeIds("owner-1")).toEqual(["extracto/C"]);

    await removeHome("owner-1", "extracto/C");
    expect(fake.rows("savedHome")).toEqual([]);
  });

  it("shows both homes again if a join is undone", async () => {
    fake.insert("savedHome", {
      ownerId: "owner-1",
      homeId: "extracto/A",
      kind: "home",
      district: "lince",
    });
    fake.insert("savedHome", {
      ownerId: "owner-1",
      homeId: "extracto/B",
      kind: "home",
      district: "san-isidro",
    });
    availableListings = [
      makeListing("extracto", "A"),
      makeListing("extracto", "B"),
    ];
    mocks.readCodes.mockImplementation(joinedHomes({}));

    const list = await getSavedHomes("owner-1");
    expect(list.map((item) => item.id).sort()).toEqual([
      "extracto/A",
      "extracto/B",
    ]);
  });

  it("keeps exact matches live, marks other extracto homes not_loaded, and removes only exact id when codes fail", async () => {
    fake.insert("savedHome", {
      ownerId: "owner-1",
      homeId: "extracto/EXACT",
      kind: "home",
      district: "lince",
    });
    fake.insert("savedHome", {
      ownerId: "owner-1",
      homeId: "extracto/OTHER",
      kind: "home",
      district: "san-isidro",
    });
    availableListings = [makeListing("extracto", "EXACT")];
    mocks.readCodes.mockResolvedValue({ status: "unavailable" });

    const list = await getSavedHomes("owner-1");
    expect(list.map((item) => [item.id, item.status]).sort()).toEqual([
      ["extracto/EXACT", "live"],
      ["extracto/OTHER", "not_loaded"],
    ]);

    await removeHome("owner-1", "extracto/EXACT");
    expect(fake.rows("savedHome").map((row) => row.homeId)).toEqual([
      "extracto/OTHER",
    ]);
  });
});

describe("ownership, validation and undo", () => {
  it("never reads or removes another owner's saved homes", async () => {
    fake.insert("savedHome", {
      ownerId: "owner-2",
      homeId: "extracto/H2",
      kind: "home",
      district: "lince",
    });

    expect(await getSavedHomes("owner-1")).toEqual([]);
    await removeHome("owner-1", "extracto/H2");
    expect(fake.rows("savedHome")).toHaveLength(1);
  });

  it("refuses saves after account deletion", async () => {
    fake.insert("deletedAccount", { mark: accountMark("owner-1") });
    availableListings = [makeListing("extracto", "H1")];

    await expect(saveHome("owner-1", "extracto/H1")).rejects.toThrow(
      "Account deleted",
    );
    expect(fake.rows("savedHome")).toEqual([]);
  });

  it("restores a gone home with valid slug and non-future date while dropping price", async () => {
    expect(
      await undoRemoveHome("owner-1", {
        id: "extracto/GONE",
        kind: "room",
        district: "not-a-slug",
        savedAt: "2999-01-01T00:00:00.000Z",
      }),
    ).toBe("saved");

    const [row] = fake.rows("savedHome");
    expect(row).toMatchObject({
      ownerId: "owner-1",
      homeId: "extracto/GONE",
      kind: "room",
      district: null,
      priceAmount: null,
      priceCurrency: null,
    });
    expect((row!.savedAt as Date).getTime()).toBeLessThanOrEqual(Date.now());
  });

  it("refuses signed-out calls and non-rental ids in server actions", async () => {
    mocks.user.mockRejectedValueOnce(new Error("Authentication required"));
    await expect(saveHomeAction({ id: "extracto/H1" })).rejects.toThrow(
      "Authentication",
    );
    await expect(saveHomeAction({ id: "pasted-123" })).rejects.toThrow();
    await expect(saveHomeAction({ id: "extracto/a/b" })).rejects.toThrow();
    mocks.user.mockRejectedValueOnce(new Error("Authentication required"));
    await expect(removeHomeAction({ id: "extracto/H1" })).rejects.toThrow(
      "Authentication",
    );
    mocks.user.mockRejectedValueOnce(new Error("Authentication required"));
    await expect(
      undoRemoveAction({
        id: "extracto/H1",
        kind: "home",
        district: "lince",
        savedAt: "2026-12-12T10:00:00.000Z",
      }),
    ).rejects.toThrow("Authentication");
  });
});

describe("moving the browser copy to the account", () => {
  const browserHome = {
    id: "extracto/H1",
    kind: "room" as const,
    district: "san-isidro",
    savedAt: "2026-12-10T10:00:00.000Z",
  };

  function savedRow(homeId: string) {
    return { ownerId: "owner-1", homeId, kind: "home", district: "lince" };
  }

  it("rebuilds the facts of a live home from the server and keeps its date", async () => {
    availableListings = [makeListing("extracto", "H1")];

    expect(await moveSavedHomes("owner-1", [browserHome])).toEqual({
      handledIds: ["extracto/H1"],
    });
    expect(fake.rows("savedHome")).toMatchObject([
      {
        ...savedRow("extracto/H1"),
        priceAmount: 2500,
        priceCurrency: "PEN",
        savedAt: new Date(browserHome.savedAt),
      },
    ]);
  });

  it("repeats nothing when the same homes are sent again", async () => {
    availableListings = [makeListing("extracto", "H1")];
    await moveSavedHomes("owner-1", [browserHome]);

    expect(await moveSavedHomes("owner-1", [browserHome])).toEqual({
      handledIds: ["extracto/H1"],
    });
    expect(fake.rows("savedHome")).toHaveLength(1);
  });

  it("handles a home the account already has, under either of its codes", async () => {
    mocks.readCodes.mockImplementation(joinedHomes({ OLD: "NEW" }));
    fake.insert("savedHome", savedRow("extracto/NEW"));

    expect(
      await moveSavedHomes("owner-1", [{ ...browserHome, id: "extracto/OLD" }]),
    ).toEqual({ handledIds: ["extracto/OLD"] });
    expect(fake.rows("savedHome")).toHaveLength(1);
  });

  it("keeps a gone or not loaded home without a price, an unknown district or a future date", async () => {
    unavailableIds = ["extracto/DOWN"];
    await moveSavedHomes("owner-1", [
      { ...browserHome, id: "extracto/GONE" },
      {
        ...browserHome,
        id: "extracto/DOWN",
        district: "not-a-slug",
        savedAt: "2999-01-01T00:00:00.000Z",
      },
    ]);

    const rows = new Map(
      fake.rows("savedHome").map((row) => [row.homeId, row]),
    );
    expect(rows.get("extracto/GONE")).toMatchObject({
      kind: "room",
      district: "san-isidro",
      priceAmount: null,
      savedAt: new Date(browserHome.savedAt),
    });
    expect(rows.get("extracto/DOWN")).toMatchObject({
      district: null,
      priceAmount: null,
    });
    const savedAt = rows.get("extracto/DOWN")!.savedAt as Date;
    expect(savedAt.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it("moves the newest first up to the limit and reports only what it handled", async () => {
    for (let index = 1; index < savedHomesConfig.maxSaved; index += 1) {
      fake.insert("savedHome", savedRow(`extracto/K${index}`));
    }

    expect(
      await moveSavedHomes("owner-1", [
        { ...browserHome, id: "extracto/OLDER" },
        {
          ...browserHome,
          id: "extracto/NEWER",
          savedAt: "2026-12-20T10:00:00.000Z",
        },
        { ...browserHome, id: "extracto/K1" },
      ]),
    ).toEqual({ handledIds: ["extracto/NEWER", "extracto/K1"] });
    expect(fake.rows("savedHome")).toHaveLength(savedHomesConfig.maxSaved);
  });

  it("refuses the move after account deletion and while signed out", async () => {
    fake.insert("deletedAccount", { mark: accountMark("owner-1") });
    await expect(moveSavedHomes("owner-1", [browserHome])).rejects.toThrow(
      "Account deleted",
    );

    mocks.user.mockRejectedValueOnce(new Error("Authentication required"));
    await expect(moveSavedHomesAction([browserHome])).rejects.toThrow(
      "Authentication",
    );
    expect(fake.rows("savedHome")).toEqual([]);
  });

  it("refreshes /guardados only when something was handled", async () => {
    await moveSavedHomesAction([]);
    expect(mocks.revalidate).not.toHaveBeenCalled();

    await moveSavedHomesAction([browserHome]);
    expect(mocks.revalidate).toHaveBeenCalledWith("/guardados");
  });

  it("reads browser homes without an account or a write, at most 50", async () => {
    mocks.user.mockRejectedValue(new Error("Authentication required"));
    mocks.readCodes.mockImplementation(joinedHomes({ OLD: "H1" }));
    availableListings = [makeListing("extracto", "H1")];

    expect(
      await readSavedHomesAction([
        browserHome,
        { ...browserHome, id: "extracto/OLD" },
        {
          ...browserHome,
          id: "extracto/GONE",
          savedAt: "2026-12-01T10:00:00.000Z",
        },
      ]),
    ).toMatchObject([
      {
        status: "live",
        id: "extracto/H1",
        storedIds: ["extracto/H1", "extracto/OLD"],
      },
      { status: "gone", id: "extracto/GONE", districtName: "San Isidro" },
    ]);
    expect(fake.rows("savedHome")).toEqual([]);

    const tooMany = Array.from({ length: 51 }, (_, index) => ({
      ...browserHome,
      id: `extracto/K${index}`,
    }));
    await expect(readSavedHomesAction(tooMany)).rejects.toThrow();
    await expect(
      readSavedHomesAction([{ ...browserHome, id: "pasted-123" }]),
    ).rejects.toThrow();
  });
});

describe("homes for sale and projects", () => {
  const source = { name: "Portal Ejemplo", allows: {} };
  const sale = {
    code: "S1",
    facts: {
      ...nothingStatedForSale,
      district: "san isidro",
      salePrice: { amount: 390000, currency: "USD" },
    },
    url: "https://portal.example/S1",
    lastSeenAt: new Date("2026-12-20T12:00:00Z"),
  };
  const project = {
    code: "P1",
    facts: {
      priceFrom: { amount: 430000, currency: "PEN" },
      areaM2: null,
      bedrooms: null,
      district: "Lince",
      stage: "construction",
    },
    url: null,
    lastSeenAt: new Date("2026-12-20T12:00:00Z"),
  };
  const ids = ["extracto-sales/S1", "extracto-projects/P1"];

  function publish() {
    mocks.sales.mockResolvedValue({
      homes: [sale],
      salesUnavailable: false,
      source,
    });
    mocks.projects.mockResolvedValue({
      status: "read",
      sourceName: source.name,
      projects: [project],
    });
  }

  function keep(homeId: string, kind: string) {
    fake.insert("savedHome", {
      ownerId: "owner-1",
      homeId,
      kind,
      district: "lince",
      priceAmount: 999,
      priceCurrency: "PEN",
      savedAt: new Date("2026-12-12T10:00:00Z"),
    });
  }

  beforeEach(() => {
    mocks.sales.mockReset();
    mocks.projects.mockReset();
    mocks.adverts.mockReset().mockResolvedValue((home: unknown) => home);
    mocks.photos.mockReset().mockImplementation(async (matches) => matches);
    publish();
  });

  it("saves the sale price and a project's from price, and reads only those codes", async () => {
    expect(await saveHome("owner-1", "extracto-sales/S1")).toBe("saved");
    expect(await saveHome("owner-1", "extracto-projects/P1")).toBe("saved");

    expect(fake.rows("savedHome")).toMatchObject([
      {
        homeId: "extracto-sales/S1",
        kind: "sale",
        district: "san-isidro",
        priceAmount: 390000,
        priceCurrency: "USD",
      },
      {
        homeId: "extracto-projects/P1",
        kind: "project",
        district: "lince",
        priceAmount: 430000,
        priceCurrency: "PEN",
      },
    ]);
    expect(mocks.sales).toHaveBeenCalledWith({ use: "free", codes: ["S1"] });
    expect(mocks.projects).toHaveBeenCalledWith(["P1"]);
    expect(mocks.readShared).not.toHaveBeenCalled();
  });

  it("lists them with today's facts", async () => {
    keep("extracto-sales/S1", "sale");
    keep("extracto-projects/P1", "project");

    expect(await getSavedHomes("owner-1")).toMatchObject([
      {
        status: "live",
        kind: "project",
        districtSlug: "lince",
        home: { facts: { priceFrom: { amount: 430000 } } },
      },
      {
        status: "live",
        kind: "sale",
        districtSlug: "san-isidro",
        home: {
          facts: { district: "San Isidro", salePrice: { amount: 390000 } },
          sharedBy: "Portal Ejemplo",
        },
      },
    ]);
  });

  it.each([
    [
      "the code is not published",
      "gone",
      { homes: [], salesUnavailable: false, source },
      { status: "read", sourceName: "Portal Ejemplo", projects: [] },
    ],
    [
      "the permission ended",
      "gone",
      { homes: [], salesUnavailable: false, source: null },
      { status: "off" },
    ],
    [
      "the read failed",
      "not_loaded",
      { homes: [], salesUnavailable: true, source },
      { status: "unavailable" },
    ],
    [
      "extracto is not configured",
      "not_loaded",
      { homes: [], salesUnavailable: false, notConnected: true, source },
      { status: "off", notConnected: true },
    ],
    [
      "the row is invalid",
      "not_loaded",
      { homes: [], salesUnavailable: false, invalidCodes: ["S1"], source },
      {
        status: "read",
        sourceName: "Portal Ejemplo",
        projects: [],
        invalidCodes: ["P1"],
      },
    ],
  ])("when %s, both show as %s without a price", async (_, status, s, p) => {
    keep(ids[0]!, "sale");
    keep(ids[1]!, "project");
    mocks.sales.mockResolvedValue(s);
    mocks.projects.mockResolvedValue(p);

    const list = await getSavedHomes("owner-1");
    expect(list.map((item) => [item.status, item.kind])).toEqual([
      [status, "project"],
      [status, "sale"],
    ]);
    expect(JSON.stringify(list)).not.toMatch(/999|price/i);
  });

  it("moves them from the browser, keeping the kind of one that is gone", async () => {
    mocks.projects.mockResolvedValue({
      status: "read",
      sourceName: "Portal Ejemplo",
      projects: [],
    });

    await moveSavedHomes(
      "owner-1",
      ids.map((id, index) => ({
        id,
        kind: index === 0 ? ("sale" as const) : ("project" as const),
        district: "lince",
        savedAt: "2026-12-12T10:00:00.000Z",
      })),
    );

    expect(fake.rows("savedHome")).toMatchObject([
      { homeId: ids[1], kind: "project", priceAmount: null },
      { homeId: ids[0], kind: "sale", priceAmount: 390000 },
    ]);
  });
});
