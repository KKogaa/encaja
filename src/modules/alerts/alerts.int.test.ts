import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { deleteAccountData } from "@/modules/account/data";
import { getBalance, getBalanceHistory } from "@/modules/credits/data";
import type { Listing } from "@/modules/listings/schema";
import { saveSearch } from "@/modules/needs/data";
import type { Needs } from "@/modules/needs/schema";
import {
  recordSource,
  saveSharedListings,
  withdrawSource,
} from "@/modules/shared-listings/data";
import { getDb } from "@/server/db";
import { setAlertLimitAction, turnOffAlertsAction } from "./actions";
import { runAlertsCommand } from "./alerts-command";
import { checkAlerts } from "./check-alerts";
import { getAlertLimit, getLatestDigest, getOwnAlerts } from "./data";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/modules/exchange-rate/data", () => ({
  latestExchangeRate: async () => null,
}));

const owner = "alert_owner";
const other = "alert_other";
const owners = { ownerId: { in: [owner, other] } };
const paid = "alert-paid";
const unpaid = "alert-unpaid";
const sources = [paid, unpaid];

const needs: Needs = {
  budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
  districts: { slugs: ["miraflores"], priority: "must" },
  bedrooms: { min: 2, priority: "must" },
};

function signIn(userId: string) {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");
  vi.stubEnv("CLERK_SECRET_KEY", "");
  vi.stubEnv("AUTH_DEV_USER_ID", userId);
}

async function permit(id: string, allowPaidUse: boolean) {
  await recordSource({
    id,
    name: "Inmobiliaria de Prueba",
    evidence: "prueba",
    grantedOn: "2026-12-20",
    allowPhotos: false,
    allowAssistant: false,
    allowPaidUse,
  });
}

async function share(
  code: string,
  changes: Partial<Listing["facts"]> = {},
  source = paid,
) {
  const facts: Listing["facts"] = {
    rent: { amount: 2000, currency: "PEN" },
    maintenance: "included",
    areaM2: 60,
    bedrooms: 2,
    district: "Miraflores",
    ...changes,
  };
  await saveSharedListings(source, [{ code, facts, url: null }]);
}

async function digestHomes(ownerId = owner) {
  const { digests } = await getOwnAlerts(ownerId);
  return digests.map(({ matches }) => matches.map(({ listing }) => listing.id));
}

async function moveDigestsToLastMonth() {
  const createdAt = new Date(Date.now() - 32 * 24 * 60 * 60_000);
  await getDb().alertDigest.updateMany({ where: owners, data: { createdAt } });
}

describe("match alerts", () => {
  beforeEach(async () => {
    vi.stubEnv("MATCH_ALERTS", "on");
    vi.stubEnv("CREDITS_STARTING", "3");
    signIn(owner);
    await permit(paid, true);
    await saveSearch(owner, needs);
    await setAlertLimitAction(2);
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    const db = getDb();
    await db.alertSetting.deleteMany({ where: owners });
    await db.alertDigest.deleteMany({ where: owners });
    await db.creditReservation.deleteMany({ where: owners });
    await db.creditEntry.deleteMany({ where: owners });
    await db.search.deleteMany({ where: owners });
    await db.sharedListing.deleteMany({
      where: { sourceId: { in: sources } },
    });
    await db.listingSource.deleteMany({ where: { id: { in: sources } } });
  });
  afterAll(() => getDb().$disconnect());

  it("puts every new match in one digest for 1 credit", async () => {
    await share("A");
    await share("B", { rent: { amount: 1800, currency: "PEN" } });

    expect(await checkAlerts()).toEqual(["sent"]);

    expect(await digestHomes()).toEqual([[`${paid}/B`, `${paid}/A`]]);
    expect(await getBalance(owner)).toBe(2);
    expect((await getBalanceHistory(owner))[0]).toMatchObject({
      reason: "alert",
      amount: -1,
    });
  });

  it("sends a home once, and later only what is new", async () => {
    await share("A");
    await checkAlerts();

    await share("A", { areaM2: 65 });
    expect(await checkAlerts()).toEqual(["no_match"]);
    expect(await getBalance(owner)).toBe(2);

    await share("B");
    expect(await checkAlerts()).toEqual(["sent"]);
    expect(await digestHomes()).toEqual([[`${paid}/B`], [`${paid}/A`]]);
    expect(await getBalance(owner)).toBe(1);
  });

  it("charges once when checks run at the same time", async () => {
    await share("A");

    const outcomes = await Promise.all([1, 2, 3].map(() => checkAlerts()));

    expect(outcomes.flat().filter((outcome) => outcome === "sent")).toEqual([
      "sent",
    ]);
    expect(outcomes.flat()).not.toContain("failed");
    expect(await digestHomes()).toEqual([[`${paid}/A`]]);
    expect(await getBalance(owner)).toBe(2);
  });

  it.each<[string, Partial<Listing["facts"]>]>([
    ["breaks a must-have", { bedrooms: 1 }],
    ["doesn't state a must-have", { bedrooms: null }],
    ["doesn't state its maintenance", { maintenance: null }],
  ])("charges nothing for a home that %s", async (_, changes) => {
    await share("A", changes);

    expect(await checkAlerts()).toEqual(["no_match"]);
    expect(await digestHomes()).toEqual([]);
    expect(await getBalance(owner)).toBe(3);
  });

  it("charges nothing for a source that doesn't allow paid use", async () => {
    await permit(unpaid, false);
    await share("A", {}, unpaid);

    expect(await checkAlerts()).toEqual(["no_match"]);
    expect(await getBalance(owner)).toBe(3);
  });

  it("charges nothing when no need is a must-have", async () => {
    await saveSearch(owner, {
      budget: { ...needs.budget, priority: "nice" },
      districts: { ...needs.districts, priority: "nice" },
    });
    await share("A");

    expect(await checkAlerts()).toEqual(["no_match"]);
    expect(await getBalance(owner)).toBe(3);
  });

  it("sends nothing without balance, and catches up after a top-up", async () => {
    vi.stubEnv("CREDITS_STARTING", "0");
    await share("A");

    expect(await checkAlerts()).toEqual(["no_credits"]);
    expect(await digestHomes()).toEqual([]);
    expect((await getOwnAlerts(owner)).pause).toBe("no_credits");

    await getDb().creditEntry.create({
      data: { ownerId: owner, key: "purchase:alert-test", amount: 1 },
    });
    expect(await checkAlerts()).toEqual(["sent"]);
    expect(await getBalance(owner)).toBe(0);
  });

  it("stops at the month's limit and starts again the next month", async () => {
    await setAlertLimitAction(1);
    await share("A");
    await checkAlerts();
    await share("B");

    expect(await checkAlerts()).toEqual(["alert_limit"]);
    expect((await getOwnAlerts(owner)).pause).toBe("alert_limit");
    expect(await getBalance(owner)).toBe(2);

    await turnOffAlertsAction();
    await setAlertLimitAction(1);
    expect(await checkAlerts()).toEqual(["alert_limit"]);

    await moveDigestsToLastMonth();
    expect(await checkAlerts()).toEqual(["sent"]);
    expect(await getBalance(owner)).toBe(1);
  });

  it("skips an account that turned its alerts off", async () => {
    await share("A");
    await turnOffAlertsAction();

    expect(await checkAlerts()).toEqual([]);
    expect(await getBalance(owner)).toBe(3);
  });

  it("goes on with the other accounts when one fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    signIn(other);
    await setAlertLimitAction(1);
    await saveSearch(other, needs);
    await getDb().alertSetting.update({
      where: { ownerId: other },
      data: { monthlyCredits: 4 },
    });
    await share("A");

    expect((await checkAlerts()).toSorted()).toEqual(["failed", "sent"]);
    expect(await digestHomes()).toEqual([[`${paid}/A`]]);
    expect(await getBalance(other)).toBe(3);
  });

  it("hides a home whose source was withdrawn", async () => {
    await share("A");
    await checkAlerts();
    await withdrawSource(paid);

    const { digests } = await getOwnAlerts(owner);
    expect(digests).toMatchObject([{ matches: [], hidden: 1 }]);
  });

  it("shows a digest only to its owner", async () => {
    await share("A");
    await checkAlerts();

    expect(await digestHomes(other)).toEqual([]);
    expect(await getLatestDigest(other)).toBeUndefined();
    expect(await getLatestDigest(owner)).toMatchObject({ homes: 1 });
  });

  it("is deleted with the account", async () => {
    await share("A");
    await checkAlerts();

    await deleteAccountData(owner);

    expect(await getAlertLimit(owner)).toBeUndefined();
    expect(await getDb().alertDigest.count({ where: owners })).toBe(0);
    expect(await getDb().alertedHome.count({ where: owners })).toBe(0);
  });

  it("reports counts and no account or listing", async () => {
    await share("A");

    expect(await runAlertsCommand()).toEqual({
      ok: true,
      lines: ["Cuentas revisadas: 1", "Alertas enviadas: 1"],
    });
  });

  it("does nothing while alerts are switched off", async () => {
    await share("A");
    vi.stubEnv("MATCH_ALERTS", "");

    expect((await runAlertsCommand()).ok).toBe(false);
    await expect(setAlertLimitAction(5)).rejects.toMatchObject({
      digest: "NEXT_HTTP_ERROR_FALLBACK;404",
    });
    expect(await getBalance(owner)).toBe(3);

    await turnOffAlertsAction();
    expect(await getAlertLimit(owner)).toBeUndefined();
  });

  it("refuses a signed-out request and a limit that isn't offered", async () => {
    await expect(setAlertLimitAction(4)).rejects.toThrow();
    signIn("");

    await expect(setAlertLimitAction(5)).rejects.toThrow("Authentication");
    await expect(turnOffAlertsAction()).rejects.toThrow("Authentication");
    expect(await getAlertLimit(owner)).toBe(2);
  });
});
