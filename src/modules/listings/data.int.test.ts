import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/server/db";
import {
  correctListingAction,
  mergeListingAction,
  saveListingsAction,
} from "./actions";
import { getOwnListings } from "./data";
import type { Listing } from "./schema";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const owners = ["listing_owner", "listing_other"];
const listing: Listing = {
  facts: {
    rent: { amount: 2200, currency: "PEN" },
    maintenance: "included",
    areaM2: null,
    bedrooms: 0,
    district: "Lince",
  },
  providedByRenter: [],
  source: {
    kind: "pasted",
    permission: "none",
    url: "https://portal.example/12",
  },
};

function signIn(userId: string) {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");
  vi.stubEnv("CLERK_SECRET_KEY", "");
  vi.stubEnv("AUTH_DEV_USER_ID", userId);
}

describe("saveListingsAction", () => {
  afterEach(async () => {
    vi.unstubAllEnvs();
    await getDb().listing.deleteMany({ where: { ownerId: { in: owners } } });
  });
  afterAll(() => getDb().$disconnect());

  it("saves listings that only their owner gets", async () => {
    signIn("listing_owner");

    await saveListingsAction([listing]);

    expect(await getOwnListings("listing_owner")).toMatchObject([listing]);
    expect(await getOwnListings("listing_other")).toEqual([]);
  });

  it("returns the oldest first", async () => {
    signIn("listing_owner");
    const newer = { ...listing, facts: { ...listing.facts, areaM2: 40 } };

    await saveListingsAction([listing]);
    await saveListingsAction([newer]);

    expect(await getOwnListings("listing_owner")).toMatchObject([
      listing,
      newer,
    ]);
  });

  it("does not store anything but facts and the source", async () => {
    signIn("listing_owner");

    await saveListingsAction([
      { ...listing, text: "987654321", facts: { ...listing.facts, text: "x" } },
    ]);

    expect(await getOwnListings("listing_owner")).toMatchObject([listing]);
    const [row] = await getDb().listing.findMany({
      where: { ownerId: "listing_owner" },
    });
    expect(row?.facts).toEqual(listing.facts);
  });

  it("refuses a signed-out request", async () => {
    signIn("");

    await expect(saveListingsAction([listing])).rejects.toThrow(
      "Authentication",
    );
  });

  it("refuses a link that is not a web page", async () => {
    signIn("listing_owner");
    const source = { ...listing.source, url: "javascript:alert(1)" };

    await expect(
      saveListingsAction([{ ...listing, source }]),
    ).rejects.toThrow();
    expect(await getOwnListings("listing_owner")).toEqual([]);
  });
});

describe("correctListingAction", () => {
  afterEach(async () => {
    vi.unstubAllEnvs();
    await getDb().listing.deleteMany({ where: { ownerId: { in: owners } } });
  });

  async function saveOne() {
    signIn("listing_owner");
    await saveListingsAction([listing]);
    const [saved] = await getOwnListings("listing_owner");
    if (!saved) throw new Error("The listing was not saved");
    return saved;
  }

  it("changes the fact and marks it as the renter's", async () => {
    const { id } = await saveOne();
    const facts = { ...listing.facts, areaM2: 55 };

    await correctListingAction({ id, before: listing.facts, facts });

    expect(await getOwnListings("listing_owner")).toEqual([
      { ...listing, id, facts, providedByRenter: ["areaM2"] },
    ]);
  });

  it("does not overwrite a newer correction", async () => {
    const { id } = await saveOne();
    const newer = { ...listing.facts, areaM2: 55 };
    await correctListingAction({ id, before: listing.facts, facts: newer });

    await expect(
      correctListingAction({
        id,
        before: listing.facts,
        facts: { ...listing.facts, bedrooms: 3 },
      }),
    ).resolves.toBe(false);
    expect(await getOwnListings("listing_owner")).toMatchObject([
      { facts: newer, providedByRenter: ["areaM2"] },
    ]);
  });

  it("answers not found for someone else's listing", async () => {
    const { id } = await saveOne();
    signIn("listing_other");

    await expect(
      correctListingAction({
        id,
        before: listing.facts,
        facts: { ...listing.facts, areaM2: 55 },
      }),
    ).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
    expect(await getOwnListings("listing_owner")).toMatchObject([listing]);
  });

  it("refuses a negative rent with a reason", async () => {
    const { id } = await saveOne();
    const rent = { amount: -1, currency: "PEN" };

    await expect(
      correctListingAction({
        id,
        before: listing.facts,
        facts: { ...listing.facts, rent },
      }),
    ).rejects.toThrow("El alquiler debe ser");
    expect(await getOwnListings("listing_owner")).toMatchObject([listing]);
  });

  it("merges into the saved listing and keeps its visit answer", async () => {
    signIn("listing_owner");
    const visit = { wouldVisit: true, reason: "" };
    await saveListingsAction([{ ...listing, visit }]);
    const { id } = (await getOwnListings("listing_owner"))[0]!;
    const facts = { ...listing.facts, areaM2: 40 };

    await expect(
      mergeListingAction({
        id,
        before: listing,
        added: { ...listing, facts },
      }),
    ).resolves.toBe(true);

    expect(await getOwnListings("listing_owner")).toMatchObject([
      { id, facts, source: listing.source },
    ]);
    expect(await getDb().visit.count({ where: { listingId: id } })).toBe(1);
  });

  it("does not merge into a listing that changed", async () => {
    const { id } = await saveOne();
    const newer = { ...listing.facts, areaM2: 55 };
    await correctListingAction({ id, before: listing.facts, facts: newer });

    await expect(
      mergeListingAction({ id, before: listing, added: listing }),
    ).resolves.toBe(false);
    expect(await getOwnListings("listing_owner")).toMatchObject([
      { facts: newer },
    ]);
  });

  it("answers not found when merging into someone else's listing", async () => {
    const { id } = await saveOne();
    signIn("listing_other");

    await expect(
      mergeListingAction({ id, before: listing, added: listing }),
    ).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  });

  it("refuses a typed listing without a district", async () => {
    signIn("listing_owner");
    const source = { kind: "manual", permission: "none", url: null };
    const facts = { ...listing.facts, district: null };

    await expect(
      saveListingsAction([{ ...listing, facts, source }]),
    ).rejects.toThrow("Falta el distrito");
    expect(await getOwnListings("listing_owner")).toEqual([]);
  });
});
