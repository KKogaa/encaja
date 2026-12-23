import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { saveListingsAction } from "@/modules/listings/actions";
import { getOwnListings, saveListings } from "@/modules/listings/data";
import type { Listing } from "@/modules/listings/schema";
import { getDb } from "@/server/db";
import { saveVisitAction } from "./actions";
import { getOwnVisits } from "./data";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const owners = ["visit_owner", "visit_other"];
const listing: Listing = {
  facts: {
    rent: null,
    maintenance: null,
    areaM2: 70,
    bedrooms: null,
    district: null,
  },
  providedByRenter: [],
  source: { kind: "pasted", permission: "none", url: null },
};

function signIn(userId: string) {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");
  vi.stubEnv("CLERK_SECRET_KEY", "");
  vi.stubEnv("AUTH_DEV_USER_ID", userId);
}

async function ownListingId() {
  await saveListings("visit_owner", [listing]);
  const [saved] = await getOwnListings("visit_owner");
  if (!saved) throw new Error("The listing was not saved");
  return saved.id;
}

describe("saveVisitAction", () => {
  afterEach(async () => {
    vi.unstubAllEnvs();
    await getDb().listing.deleteMany({ where: { ownerId: { in: owners } } });
  });
  afterAll(() => getDb().$disconnect());

  it("keeps one answer per listing, which can be changed", async () => {
    const listingId = await ownListingId();
    signIn("visit_owner");

    await saveVisitAction({ listingId, wouldVisit: true, reason: "Cerca" });
    await saveVisitAction({ listingId, wouldVisit: false, reason: "" });

    expect(await getOwnVisits("visit_owner")).toEqual({
      [listingId]: { wouldVisit: false, reason: "" },
    });
    expect(await getOwnVisits("visit_other")).toEqual({});
  });

  it("answers 404 for someone else's listing and saves nothing", async () => {
    const listingId = await ownListingId();
    signIn("visit_other");

    await expect(
      saveVisitAction({ listingId, wouldVisit: true, reason: "" }),
    ).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    expect(await getOwnVisits("visit_owner")).toEqual({});
    expect(await getOwnVisits("visit_other")).toEqual({});
  });

  it("refuses a reason over the limit", async () => {
    const listingId = await ownListingId();
    signIn("visit_owner");

    await expect(
      saveVisitAction({
        listingId,
        wouldVisit: true,
        reason: "a".repeat(201),
      }),
    ).rejects.toThrow();
    expect(await getOwnVisits("visit_owner")).toEqual({});
  });

  it("saves the answers that come with moved listings", async () => {
    signIn("visit_owner");
    const visit = { wouldVisit: false, reason: "Lejos" };

    await saveListingsAction([listing, { ...listing, visit }]);

    const [first, second] = await getOwnListings("visit_owner");
    expect(await getOwnVisits("visit_owner")).toEqual({
      [second?.id ?? ""]: visit,
    });
    expect(first?.id).not.toBe(second?.id);
  });

  it("removes the answer with its listing", async () => {
    const listingId = await ownListingId();
    signIn("visit_owner");
    await saveVisitAction({ listingId, wouldVisit: true, reason: "" });

    await getDb().listing.delete({ where: { id: listingId } });

    expect(await getOwnVisits("visit_owner")).toEqual({});
  });
});
