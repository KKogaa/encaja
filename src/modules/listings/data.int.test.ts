import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/server/db";
import { saveListingsAction } from "./actions";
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

    expect(await getOwnListings("listing_owner")).toEqual([listing]);
    expect(await getOwnListings("listing_other")).toEqual([]);
  });

  it("returns the oldest first", async () => {
    signIn("listing_owner");
    const newer = { ...listing, facts: { ...listing.facts, areaM2: 40 } };

    await saveListingsAction([listing]);
    await saveListingsAction([newer]);

    expect(await getOwnListings("listing_owner")).toEqual([listing, newer]);
  });

  it("does not store anything but facts and the source", async () => {
    signIn("listing_owner");

    await saveListingsAction([
      { ...listing, text: "987654321", facts: { ...listing.facts, text: "x" } },
    ]);

    expect(await getOwnListings("listing_owner")).toEqual([listing]);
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
