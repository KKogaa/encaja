import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { getOwnListings, saveListings } from "@/modules/listings/data";
import type { Listing } from "@/modules/listings/schema";
import { saveSearch } from "@/modules/needs/data";
import type { Needs } from "@/modules/needs/schema";
import { getDb } from "@/server/db";
import { deleteAccountAction } from "./actions";

const { clerkAuth, deleteUser } = vi.hoisted(() => ({
  clerkAuth: vi.fn(),
  deleteUser: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({
  auth: clerkAuth,
  clerkClient: async () => ({ users: { deleteUser } }),
}));

const needs: Needs = {
  budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
  districts: { slugs: ["miraflores"], priority: "must" },
};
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
const owners = ["delete_me", "delete_keep"];

function signIn(userId: string | null) {
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "publishable");
  vi.stubEnv("CLERK_SECRET_KEY", "secret");
  clerkAuth.mockResolvedValue({ userId });
}

async function remainingOwners() {
  const rows = await getDb().search.findMany({
    where: { ownerId: { in: owners } },
    select: { ownerId: true },
    orderBy: { ownerId: "asc" },
  });
  return rows.map(({ ownerId }) => ownerId);
}

describe("deleteAccountAction", () => {
  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.resetAllMocks();
    await getDb().search.deleteMany({ where: { ownerId: { in: owners } } });
    await getDb().listing.deleteMany({ where: { ownerId: { in: owners } } });
  });
  afterAll(() => getDb().$disconnect());

  it("removes only the signed-in renter's rows and Clerk user", async () => {
    await saveSearch("delete_me", needs);
    await saveSearch("delete_keep", needs);
    await saveListings("delete_me", [listing]);
    await saveListings("delete_keep", [listing]);
    signIn("delete_me");

    await deleteAccountAction();

    expect(await remainingOwners()).toEqual(["delete_keep"]);
    expect(await getOwnListings("delete_me")).toEqual([]);
    expect(await getOwnListings("delete_keep")).toMatchObject([listing]);
    expect(deleteUser).toHaveBeenCalledExactlyOnceWith("delete_me");
  });

  it("removes nothing for a signed-out request", async () => {
    await saveSearch("delete_keep", needs);
    signIn(null);

    await expect(deleteAccountAction()).rejects.toThrow("Authentication");
    expect(await remainingOwners()).toEqual(["delete_keep"]);
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("knows every table that holds account data", async () => {
    const tables = await getDb().$queryRaw<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.columns
      WHERE table_schema = current_schema() AND column_name = 'ownerId'
      ORDER BY table_name`;

    // A new table here must also be emptied by deleteAccountData.
    expect(tables).toEqual([
      { table_name: "listings" },
      { table_name: "searches" },
      { table_name: "visits" },
    ]);
  });
});
