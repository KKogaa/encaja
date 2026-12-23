import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { compareAction } from "@/modules/comparison/actions";
import { correctListingAction } from "@/modules/listings/actions";
import { getOwnListings, saveListings } from "@/modules/listings/data";
import type { Listing } from "@/modules/listings/schema";
import { saveNeedsAction } from "@/modules/needs/actions";
import type { Needs } from "@/modules/needs/schema";
import {
  recordSource,
  saveSharedListings,
} from "@/modules/shared-listings/data";
import {
  adjustShortlistAction,
  openShortlistAction,
} from "@/modules/shortlist/actions";
import { getOwnShortlist } from "@/modules/shortlist/own-shortlist";
import { getDb } from "@/server/db";
import { getBalance } from "./data";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/modules/exchange-rate/data", () => ({
  latestExchangeRate: async () => null,
}));

const owner = "spend_owner";
const other = "spend_other";
const owners = { ownerId: { in: [owner, other] } };
const sources = ["spend-free", "spend-paid"];

function home(amount: number): Listing {
  return {
    facts: {
      rent: { amount, currency: "PEN" },
      maintenance: "included",
      areaM2: 60,
      bedrooms: 2,
      district: "Miraflores",
    },
    providedByRenter: [],
    source: { kind: "pasted", permission: "none", url: null },
  };
}

function upTo(maxMonthly: number): Needs {
  return {
    budget: { maxMonthly, currency: "PEN", priority: "must" },
    districts: { slugs: ["miraflores"], priority: "must" },
  };
}

function signIn(userId: string) {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");
  vi.stubEnv("CLERK_SECRET_KEY", "");
  vi.stubEnv("AUTH_DEV_USER_ID", userId);
}

async function costs() {
  const { shortlist } = await getOwnShortlist(owner);
  if (shortlist?.result.status !== "ranked") return shortlist?.result.status;
  return shortlist.result.matches.map(({ cost }) =>
    cost.status === "unknown" ? null : cost.amount,
  );
}

async function listingIds(ownerId = owner) {
  return (await getOwnListings(ownerId)).map(({ id }) => id);
}

describe("spending credits", () => {
  beforeEach(async () => {
    vi.stubEnv("CREDITS_STARTING", "2");
    signIn(owner);
    await saveListings(owner, [home(2000), home(2500)]);
    await saveNeedsAction(upTo(3000));
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    const db = getDb();
    await db.creditReservation.deleteMany({ where: owners });
    await db.creditEntry.deleteMany({ where: owners });
    await db.listing.deleteMany({ where: owners });
    await db.search.deleteMany({ where: owners });
    await db.sharedListing.deleteMany({
      where: { sourceId: { in: sources } },
    });
    await db.listingSource.deleteMany({ where: { id: { in: sources } } });
  });
  afterAll(() => getDb().$disconnect());

  it("withholds the matches until 1 credit is spent, then keeps them", async () => {
    expect(await costs()).toBeUndefined();
    expect(await getBalance(owner)).toBe(2);

    expect(await openShortlistAction({ pay: true })).toBe("delivered");

    expect(await costs()).toEqual([2000, 2500]);
    expect(await openShortlistAction({ pay: true })).toBe("delivered");
    expect(await getBalance(owner)).toBe(1);
  });

  it("charges nothing for pasting, correcting, or going back", async () => {
    await openShortlistAction({ pay: true });
    await saveListings(owner, [home(1500)]);
    const [first] = await getOwnListings(owner);
    await correctListingAction({
      id: first?.id,
      before: first?.facts,
      facts: { ...home(1900).facts },
    });
    await adjustShortlistAction(upTo(1800));
    await adjustShortlistAction(upTo(3000));

    expect(await costs()).toHaveLength(3);
    expect(await getBalance(owner)).toBe(1);
  });

  it("delivers 3 refinements for free and not the fourth", async () => {
    await openShortlistAction({ pay: true });
    await adjustShortlistAction(upTo(2900));
    await adjustShortlistAction(upTo(2800));
    await adjustShortlistAction(upTo(2700));
    expect(await costs()).toEqual([2000, 2500]);

    await adjustShortlistAction(upTo(2600));

    expect(await costs()).toBeUndefined();
    expect(await openShortlistAction({ pay: false })).toBe("needs_credit");
    expect(await getBalance(owner)).toBe(1);
  });

  it("keeps an adjustment whose shortlist could not be opened", async () => {
    await openShortlistAction({ pay: true });
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(getDb(), "$transaction").mockRejectedValueOnce(
      new Error("no database"),
    );

    await adjustShortlistAction(upTo(2900));

    expect(await costs()).toBeUndefined();
    expect(await openShortlistAction({ pay: false })).toBe("delivered");
    expect(await costs()).toEqual([2000, 2500]);
    expect(await getBalance(owner)).toBe(1);
  });

  it("shows that nothing fits without charging", async () => {
    await saveNeedsAction(upTo(1000));

    expect(await costs()).toBe("nothing_fits");
    expect(await openShortlistAction({ pay: true })).toBe("no_match");
    expect(await getBalance(owner)).toBe(2);
  });

  it("charges only for shared listings that allow paid use", async () => {
    await getDb().listing.deleteMany({ where: owners });
    const source = {
      name: "Inmobiliaria de Prueba",
      evidence: "prueba",
      grantedOn: "2026-12-20",
      allowPhotos: false,
      allowAssistant: false,
    };
    await recordSource({ ...source, id: "spend-free", allowPaidUse: false });
    await recordSource({ ...source, id: "spend-paid", allowPaidUse: true });
    const shared = (amount: number) => [
      { code: "A", facts: home(amount).facts, url: null },
    ];
    await saveSharedListings("spend-free", shared(1111));
    await saveSharedListings("spend-paid", shared(1222));

    await openShortlistAction({ pay: true });

    const shown = await costs();
    expect(shown).toContain(1222);
    expect(shown).not.toContain(1111);
  });

  it("spends 1 credit on a comparison and none to open it again", async () => {
    const ids = await listingIds();

    expect(await compareAction({ ids, pay: true })).toMatchObject({
      status: "delivered",
      result: { homes: [{}, {}] },
    });
    await saveNeedsAction(upTo(2100));
    expect(
      await compareAction({ ids: ids.toReversed(), pay: false }),
    ).toMatchObject({ status: "delivered" });

    expect(await getBalance(owner)).toBe(1);
  });

  it("answers 404 for someone else's listing and releases the credit", async () => {
    await saveListings(other, [home(1000)]);
    const [mine] = await listingIds();
    const [theirs] = await listingIds(other);

    await expect(
      compareAction({ ids: [mine, theirs], pay: true }),
    ).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    expect(await getBalance(owner)).toBe(2);
    expect(await getDb().creditReservation.count({ where: owners })).toBe(0);
  });

  it("refuses a signed-out request", async () => {
    signIn("");

    await expect(openShortlistAction({ pay: true })).rejects.toThrow(
      "Authentication",
    );
    await expect(compareAction({ ids: ["a", "b"], pay: true })).rejects.toThrow(
      "Authentication",
    );
  });
});
