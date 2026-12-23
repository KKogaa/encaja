import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { POST } from "@/app/api/mcp/route";
import { getBalance } from "@/modules/credits/data";
import { saveListings } from "@/modules/listings/data";
import type { Listing } from "@/modules/listings/schema";
import { saveNeedsAction } from "@/modules/needs/actions";
import type { Needs } from "@/modules/needs/schema";
import {
  recordSource,
  saveSharedListings,
  withdrawSource,
} from "@/modules/shared-listings/data";
import {
  adjustShortlistAction,
  openShortlistAction,
} from "@/modules/shortlist/actions";
import { getDb } from "@/server/db";
import {
  connectAssistantAction,
  disconnectAssistantAction,
  setDailyLimitAction,
} from "./actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/modules/exchange-rate/data", () => ({
  latestExchangeRate: async () => null,
}));

const owner = "assistant_owner";
const other = "assistant_other";
const owners = { ownerId: { in: [owner, other] } };
const sources = ["assistant-yes", "assistant-no", "assistant-unpaid"];
const endpoint = "http://localhost:3000/api/mcp";

function home(amount: number, bedrooms: number | null): Listing {
  return {
    facts: {
      rent: { amount, currency: "PEN" },
      maintenance: "included",
      areaM2: 60,
      bedrooms,
      district: "Miraflores",
    },
    providedByRenter: [],
    source: { kind: "pasted", permission: "none", url: null },
  };
}

function upTo(maxMonthly: number): Needs {
  return {
    budget: { maxMonthly, currency: "PEN", priority: "must" },
    bedrooms: { min: 2, priority: "must" },
    districts: { slugs: ["miraflores"], priority: "must" },
  };
}

function signIn(userId: string) {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");
  vi.stubEnv("CLERK_SECRET_KEY", "");
  vi.stubEnv("AUTH_DEV_USER_ID", userId);
}

async function shareHome(
  id: string,
  amount: number,
  allows: { allowPaidUse: boolean; allowAssistant: boolean },
) {
  await recordSource({
    id,
    name: "Inmobiliaria de Prueba",
    evidence: "prueba",
    grantedOn: "2026-12-20",
    allowPhotos: false,
    ...allows,
  });
  const { facts } = home(amount, 2);
  await saveSharedListings(id, [{ code: "A", facts, url: null }]);
}

async function ask(
  token: string,
  name = "ver_opciones",
  args?: { id_operacion: string },
) {
  const client = new Client({ name: "test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(endpoint), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
    fetch: async (url, init) =>
      init?.method === "POST"
        ? POST(new Request(url, init))
        : new Response(null, { status: 405 }),
  });
  await client.connect(transport);
  const { content } = await client.callTool({ name, arguments: args });
  await client.close();
  return JSON.stringify(content);
}

async function open(token: string, operationId?: string) {
  const args = operationId ? { id_operacion: operationId } : undefined;
  return ask(token, "abrir_opciones", args);
}

async function spendFreeAdjustments() {
  await adjustShortlistAction(upTo(2900));
  await adjustShortlistAction(upTo(2800));
  await adjustShortlistAction(upTo(2700));
  await saveNeedsAction(upTo(2600));
}

async function makeOlder(minutes: number) {
  const createdAt = new Date(Date.now() - minutes * 60_000);
  await getDb().assistantResult.updateMany({
    where: owners,
    data: { createdAt },
  });
}

async function statusFor(authorization?: string) {
  const request = new Request(endpoint, {
    method: "POST",
    headers: {
      accept: "application/json, text/event-stream",
      "content-type": "application/json",
      ...(authorization && { authorization }),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
  return (await POST(request)).status;
}

describe("connecting an assistant", () => {
  beforeEach(async () => {
    vi.stubEnv("ASSISTANT_ACCESS", "on");
    vi.stubEnv("CREDITS_STARTING", "2");
    signIn(owner);
    await saveListings(owner, [home(2000, 2), home(2100, null)]);
    await saveListings(other, [home(1500, 2)]);
    await saveNeedsAction(upTo(3000));
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    const db = getDb();
    await db.assistantToken.deleteMany({ where: owners });
    await db.assistantLimit.deleteMany({ where: owners });
    await db.assistantResult.deleteMany({ where: owners });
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

  it("shows only the renter's own homes, with the site's labels", async () => {
    await openShortlistAction({ pay: true });
    const { token } = await connectAssistantAction();
    signIn(other);

    const answer = await ask(token);

    expect(answer).toContain("2,000");
    expect(answer).not.toContain("1,500");
    expect(answer).toMatch(/Por confirmar: [^\\]*dormitorios/i);
    expect(answer).toMatch(/no indicado/i);
  });

  it("ver_opciones never spends: it sends an unopened result to the site", async () => {
    const { token } = await connectAssistantAction();

    const answer = await ask(token);

    expect(answer).toContain("http://localhost:3000/opciones");
    expect(answer).not.toContain("2,000");
    expect(await getBalance(owner)).toBe(2);
  });

  it("says what excluded the most when nothing fits", async () => {
    await saveNeedsAction(upTo(100));
    const { token } = await connectAssistantAction();

    expect(await ask(token)).toContain("Lo que más descartó");
    expect(await getBalance(owner)).toBe(2);
  });

  it("hides the cause when a match fails", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    await getDb().listing.updateMany({
      where: { ownerId: owner },
      data: { facts: "unreadable" },
    });
    const { token } = await connectAssistantAction();

    const answer = await ask(token);
    logged.mockRestore();

    expect(answer).toContain("No pudimos buscar tus opciones");
    expect(answer).not.toMatch(/invalid|expected/i);
  });

  it("asks for needs when none are saved", async () => {
    await getDb().search.deleteMany({ where: owners });
    const { token } = await connectAssistantAction();

    expect(await ask(token)).toContain("http://localhost:3000/necesidades");
  });

  it("excludes homes whose source does not permit assistants or paid use", async () => {
    await shareHome("assistant-yes", 1111, {
      allowPaidUse: true,
      allowAssistant: true,
    });
    await shareHome("assistant-no", 1222, {
      allowPaidUse: true,
      allowAssistant: false,
    });
    await shareHome("assistant-unpaid", 1333, {
      allowPaidUse: false,
      allowAssistant: true,
    });
    await openShortlistAction({ pay: true });
    const { token } = await connectAssistantAction();

    const answer = await ask(token);

    expect(answer).toContain("1,111");
    expect(answer).toContain("Compartido por Inmobiliaria de Prueba");
    expect(answer).not.toContain("1,222");
    expect(answer).not.toContain("1,333");
  });

  it("denies a missing, unknown, expired, replaced or revoked key", async () => {
    const replaced = await connectAssistantAction();
    const { token } = await connectAssistantAction();
    const bearer = `Bearer ${token}`;

    expect(await statusFor(bearer)).toBe(200);
    expect(await statusFor()).toBe(401);
    expect(await statusFor("Bearer encaja_unknown")).toBe(401);
    expect(await statusFor(`Bearer ${replaced.token}`)).toBe(401);

    await getDb().assistantToken.update({
      where: { ownerId: owner },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(await statusFor(bearer)).toBe(401);

    const renewed = await connectAssistantAction();
    await disconnectAssistantAction();
    expect(await statusFor(`Bearer ${renewed.token}`)).toBe(401);
  });

  it("stores no readable key", async () => {
    const { token } = await connectAssistantAction();

    const rows = await getDb().assistantToken.findMany({ where: owners });
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it("is closed unless it is turned on", async () => {
    const { token } = await connectAssistantAction();
    vi.stubEnv("ASSISTANT_ACCESS", "");

    expect(await statusFor(`Bearer ${token}`)).toBe(404);
    await expect(connectAssistantAction()).rejects.toMatchObject({
      digest: "NEXT_HTTP_ERROR_FALLBACK;404",
    });
  });

  it("refuses a signed-out renter", async () => {
    signIn("");

    await expect(connectAssistantAction()).rejects.toThrow("Authentication");
    await expect(disconnectAssistantAction()).rejects.toThrow("Authentication");
    await expect(setDailyLimitAction(5)).rejects.toThrow("Authentication");
  });

  describe("spending", () => {
    it("opens the matches for 1 credit", async () => {
      const { token } = await connectAssistantAction();

      expect(await open(token)).toContain("2,000");
      expect(await getBalance(owner)).toBe(1);
      expect(await ask(token)).toContain("2,000");
    });

    it("stops at the daily limit and keeps the free calls", async () => {
      const { token } = await connectAssistantAction();
      await open(token);
      await spendFreeAdjustments();

      const refused = await open(token);

      expect(refused).toContain("no puede gastar más créditos hoy");
      expect(refused).toContain("1 crédito al día");
      expect(refused).not.toContain("2,000");
      expect(await getBalance(owner)).toBe(1);

      await saveNeedsAction(upTo(3000));
      expect(await ask(token)).toContain("2,000");
      expect(await open(token, "free")).toContain("2,000");
      expect(await getBalance(owner)).toBe(1);
    });

    it("counts only what the assistant spent today", async () => {
      vi.stubEnv("CREDITS_STARTING", "3");
      await openShortlistAction({ pay: true });
      await spendFreeAdjustments();
      const { token } = await connectAssistantAction();
      await open(token);
      expect(await getBalance(owner)).toBe(1);

      await getDb().creditEntry.updateMany({
        where: { ownerId: owner, byAssistant: true },
        data: { createdAt: new Date(Date.now() - 24 * 60 * 60_000) },
      });
      for (const budget of [2500, 2400, 2300])
        await adjustShortlistAction(upTo(budget));
      await saveNeedsAction(upTo(2200));

      expect(await open(token)).toContain("2,000");
      expect(await getBalance(owner)).toBe(0);
    });

    it("names the limit, not the empty balance, when both stop it", async () => {
      vi.stubEnv("CREDITS_STARTING", "1");
      const { token } = await connectAssistantAction();
      await open(token);
      await spendFreeAdjustments();

      expect(await open(token)).toContain("no puede gastar más créditos hoy");

      await setDailyLimitAction(2);
      expect(await open(token)).toContain("No tienes créditos");
    });

    it("follows the renter's own limit", async () => {
      const { token } = await connectAssistantAction();
      expect(await ask(token)).toContain("use abrir_opciones");

      await setDailyLimitAction(0);
      expect(await ask(token)).not.toContain("abrir_opciones");
      expect(await open(token)).toContain("0 créditos al día");

      await setDailyLimitAction(2);
      expect(await open(token)).toContain("2,000");
      await spendFreeAdjustments();
      expect(await open(token)).toContain("2,000");
      expect(await getBalance(owner)).toBe(0);

      await expect(setDailyLimitAction(9999)).rejects.toThrow();
    });

    it("returns the saved result for the same operation, whatever changed", async () => {
      await setDailyLimitAction(10);
      const { token } = await connectAssistantAction();
      await open(token, "op-1");
      await spendFreeAdjustments();
      await makeOlder(60);

      const retried = await open(token, "op-1");
      expect(retried).toContain("sin otro cobro");
      expect(retried).toContain("2,000");
      expect(await getBalance(owner)).toBe(1);

      await getDb().search.deleteMany({ where: owners });
      expect(await open(token, "op-1")).toContain("sin otro cobro");
    });

    it("returns the saved result for the same request within 10 minutes", async () => {
      const { token } = await connectAssistantAction();
      await open(token);
      await saveListings(owner, [home(1900, 2)]);

      const repeated = await open(token);
      expect(repeated).toContain("sin otro cobro");
      expect(repeated).not.toContain("1,900");

      await makeOlder(11);
      expect(await open(token)).toContain("1,900");
      expect(await getBalance(owner)).toBe(1);
    });

    it("never answers changed needs with an earlier result, without an operation", async () => {
      const { token } = await connectAssistantAction();
      await open(token);
      await saveNeedsAction(upTo(2050));

      const answer = await open(token);

      expect(answer).not.toContain("sin otro cobro");
      expect(answer).not.toContain("2,100");
    });

    it("charges simultaneous calls once", async () => {
      await setDailyLimitAction(10);
      const { token } = await connectAssistantAction();

      await Promise.all([
        ...Array.from({ length: 4 }, () => open(token, "op-1")),
        ...Array.from({ length: 4 }, () => open(token)),
      ]);

      expect(await getBalance(owner)).toBe(1);
      expect(await open(token, "op-1")).toContain("sin otro cobro");
    });

    it("keeps each renter's operations apart", async () => {
      const mine = await connectAssistantAction();
      await open(mine.token, "op-1");
      signIn(other);
      await saveNeedsAction(upTo(3000));
      const theirs = await connectAssistantAction();

      const answer = await open(theirs.token, "op-1");

      expect(answer).toContain("1,500");
      expect(answer).not.toContain("2,000");
    });

    it("charges nothing and saves nothing when nothing fits", async () => {
      await saveNeedsAction(upTo(100));
      const { token } = await connectAssistantAction();
      expect(await open(token, "op-1")).toContain("Lo que más descartó");
      expect(await getBalance(owner)).toBe(2);

      await saveNeedsAction(upTo(3000));
      expect(await open(token, "op-1")).toContain("2,000");
    });

    it("hides a saved result once a source withdraws its homes", async () => {
      await shareHome("assistant-yes", 1111, {
        allowPaidUse: true,
        allowAssistant: true,
      });
      const { token } = await connectAssistantAction();
      expect(await open(token, "op-1")).toContain("1,111");

      await withdrawSource("assistant-yes");

      const retried = await open(token, "op-1");
      expect(retried).toContain("ya no se pueden mostrar");
      expect(retried).not.toContain("1,111");
      expect(await getBalance(owner)).toBe(1);
    });
  });
});
