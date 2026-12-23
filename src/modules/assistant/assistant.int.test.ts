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
} from "@/modules/shared-listings/data";
import { openShortlistAction } from "@/modules/shortlist/actions";
import { getDb } from "@/server/db";
import { connectAssistantAction, disconnectAssistantAction } from "./actions";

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

async function ask(token: string) {
  const client = new Client({ name: "test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(endpoint), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
    fetch: async (url, init) =>
      init?.method === "POST"
        ? POST(new Request(url, init))
        : new Response(null, { status: 405 }),
  });
  await client.connect(transport);
  const { content } = await client.callTool({ name: "ver_opciones" });
  await client.close();
  return JSON.stringify(content);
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

  it("never spends a credit: it sends an unopened result to the site", async () => {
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
  });
});
