import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { getOwnListings, saveListings } from "@/modules/listings/data";
import type { Listing } from "@/modules/listings/schema";
import { saveSearch } from "@/modules/needs/data";
import type { Needs } from "@/modules/needs/schema";
import { getDb } from "@/server/db";
import { deliverResult, getBalance } from "@/modules/credits/data";
import { applyNotice } from "@/modules/purchases/data";
import { deleteAccountAction } from "./actions";

const { clerkAuth, deleteUser, getUser } = vi.hoisted(() => ({
  clerkAuth: vi.fn(),
  deleteUser: vi.fn(),
  getUser: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({
  auth: clerkAuth,
  clerkClient: async () => ({ users: { deleteUser, getUser } }),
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

async function useCredits(ownerId: string) {
  getUser.mockResolvedValue({
    emailAddresses: [{ verification: { status: "verified" } }],
  });
  await deliverResult(
    ownerId,
    { kind: "shortlist", request: "a", pay: true },
    async () => "a",
  );
  await getDb().creditReservation.create({
    data: { ownerId, expiresAt: new Date() },
  });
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
    await getDb().creditEntry.deleteMany({
      where: { ownerId: { in: owners } },
    });
    await getDb().creditReservation.deleteMany({
      where: { ownerId: { in: owners } },
    });
    await getDb().purchase.deleteMany({ where: { ownerId: { in: owners } } });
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

  it("removes only the signed-in renter's credits", async () => {
    signIn("delete_me");
    await useCredits("delete_me");
    await useCredits("delete_keep");

    await deleteAccountAction();

    const where = { ownerId: "delete_me" };
    expect(await getDb().creditEntry.count({ where })).toBe(0);
    expect(await getDb().creditResult.count({ where })).toBe(0);
    expect(await getDb().creditReservation.count({ where })).toBe(0);
    expect(await getBalance("delete_keep")).toBe(2);
  });

  it("removes purchases, and a later payment notice adds nothing", async () => {
    const [mine] = await Promise.all(
      owners.map((ownerId) =>
        getDb().purchase.create({
          data: { ownerId, credits: 10, priceInCentimos: 1000 },
        }),
      ),
    );
    vi.spyOn(console, "warn").mockImplementation(() => {});
    signIn("delete_me");

    await deleteAccountAction();
    await applyNotice({
      noticeId: "delete_late",
      purchaseId: mine!.id,
      status: "paid",
    });

    const count = (ownerId: string) =>
      getDb().purchase.count({ where: { ownerId } });
    expect(await count("delete_me")).toBe(0);
    expect(await count("delete_keep")).toBe(1);
    expect(
      await getDb().creditEntry.count({ where: { ownerId: "delete_me" } }),
    ).toBe(0);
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
      { table_name: "alert_digests" },
      { table_name: "alert_settings" },
      { table_name: "alerted_homes" },
      { table_name: "assistant_limits" },
      { table_name: "assistant_results" },
      { table_name: "assistant_tokens" },
      { table_name: "credit_entries" },
      { table_name: "credit_reservations" },
      { table_name: "credit_results" },
      { table_name: "listings" },
      { table_name: "purchases" },
      { table_name: "searches" },
      { table_name: "visits" },
    ]);
  });
});
