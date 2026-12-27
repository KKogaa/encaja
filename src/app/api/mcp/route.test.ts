// @vitest-environment node
import { ClerkAPIResponseError } from "@clerk/nextjs/errors";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deleteAccountData } from "@/modules/account/data";
import {
  allowAssistant,
  disconnectAssistant,
  listAssistants,
} from "@/modules/assistant/assistants";
import * as creditsConfigModule from "@/modules/credits/config";
import { getBalance } from "@/modules/credits/data";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Needs } from "@/modules/needs/schema";
import { accountMark } from "@/server/account-mark";
import { fakeDb } from "../../../../tests/fake-db";
import { DELETE, GET, POST } from "./route";

const fake = fakeDb();
const { verify, readShared } = vi.hoisted(() => ({
  verify: vi.fn(),
  readShared: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  clerkClient: async () => ({ idPOAuthAccessToken: { verify } }),
}));
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ hasVerifiedEmail: async () => true }));
vi.mock("@/modules/shared-listings/data", () => ({
  getActiveSharedListings: readShared,
}));
vi.mock("@/modules/districts/data", () => ({
  listDistricts: async () => [
    { slug: "lince", name: "Lince" },
    { slug: "miraflores", name: "Miraflores" },
  ],
}));
vi.mock("@/modules/exchange-rate/data", () => ({
  latestExchangeRate: async () => null,
}));

const address = "https://encaja.example.pe/api/mcp";
const metadataUrl =
  "https://encaja.example.pe/.well-known/oauth-protected-resource/api/mcp";
const validPk = `pk_test_${Buffer.from("example.clerk.accounts.dev$").toString("base64")}`;
const opaqueToken = (suffix: string) => `oat_${suffix}`;
const jwtToken = "aaa.bbb.ccc";

const apiError = (status: number) =>
  new ClerkAPIResponseError("Clerk error", { data: [], status });

const validClaim = (overrides: Record<string, unknown> = {}) => ({
  subject: "user_1",
  clientId: "https://claude.example/client.json",
  revoked: false,
  expired: false,
  aud: [address],
  ...overrides,
});

function mcpRequest(body: unknown, authorization?: string, host = "evil.test") {
  return new Request(`https://${host}/api/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(authorization ? { authorization } : {}),
    },
    body: JSON.stringify(body),
  });
}

const initializeBody = (name: string) => ({
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name, version: "1.0.0" },
  },
});

const toolsListBody = {
  jsonrpc: "2.0",
  id: 2,
  method: "tools/list",
  params: {},
};

const callToolBody = (name: string, args: Record<string, unknown> = {}) => ({
  jsonrpc: "2.0",
  id: 3,
  method: "tools/call",
  params: { name, arguments: args },
});

function home(sourceId: string, code: string, district: string) {
  return {
    sourceId,
    code,
    facts: {
      ...nothingStated,
      rent: { amount: 2000, currency: "PEN" },
      maintenance: "included",
      district,
    },
    url: null,
    source: { name: "Inmobiliaria de Prueba" },
    lastSeenAt: null,
  };
}

const needsIn = (slug: string): Needs => ({
  budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
  districts: { slugs: [slug], priority: "must" },
});

function enableAccess(url = address) {
  vi.stubEnv("ASSISTANT_ACCESS", "on");
  vi.stubEnv("ASSISTANT_URL", url);
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", validPk);
  vi.stubEnv("CLERK_SECRET_KEY", "sk_test_secret");
}

async function readJsonRpc(response: Response) {
  return (await response.json()) as {
    result?: {
      tools?: Array<{
        name: string;
        description?: string;
        annotations?: { readOnlyHint?: boolean };
      }>;
      content?: Array<{ text: string }>;
    };
  };
}

beforeEach(() => {
  fake.reset();
  verify.mockReset();
  readShared.mockReset();
  enableAccess();
  readShared.mockResolvedValue({
    listings: [
      home("agency", "L1", "Lince"),
      home("agency", "M1", "Miraflores"),
    ],
    extractoUnavailable: false,
  });
});

describe("A1: missing or invalid authorization", () => {
  it("returns 401 with resource metadata and no error when no token is sent", async () => {
    const response = await POST(mcpRequest(toolsListBody));

    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toBe(
      `Bearer resource_metadata="${metadataUrl}", scope="openid"`,
    );
    expect(verify).not.toHaveBeenCalled();
  });

  it("returns 401 without calling Clerk for Basic or malformed bearer tokens", async () => {
    const basic = await POST(mcpRequest(toolsListBody, "Basic dXNlcjpwYXNz"));
    expect(basic.status).toBe(401);
    expect(basic.headers.get("WWW-Authenticate")).toBe(
      `Bearer resource_metadata="${metadataUrl}", scope="openid"`,
    );

    const garbage = await POST(mcpRequest(toolsListBody, "Bearer garbage!"));
    expect(garbage.status).toBe(401);
    expect(garbage.headers.get("WWW-Authenticate")).toBe(
      `Bearer resource_metadata="${metadataUrl}", scope="openid", error="invalid_token"`,
    );

    expect(verify).not.toHaveBeenCalled();
  });
});

describe("A3: rejected tokens", () => {
  it.each([
    ["revoked", validClaim({ revoked: true })],
    ["expired", validClaim({ expired: true })],
    ["inactive", { active: false }],
    ["missing aud", validClaim({ aud: undefined })],
    ["other aud", validClaim({ aud: ["https://other.example/api/mcp"] })],
    ["trailing slash aud", validClaim({ aud: `${address}/` })],
    ["non-user subject", validClaim({ subject: "org_1" })],
    ["bare user_ prefix", validClaim({ subject: "user_" })],
    ["blank clientId", validClaim({ clientId: "   " })],
  ])("rejects %s token with 401 and touches no table", async (_, result) => {
    verify.mockResolvedValue(result);

    const response = await POST(
      mcpRequest(callToolBody("ver_opciones"), `Bearer ${opaqueToken("bad")}`),
    );

    expect(response.status).toBe(401);
    expect(fake.rows("connectedAssistant")).toEqual([]);
    expect(fake.rows("creditEntry")).toEqual([]);
    expect(fake.rows("creditReservation")).toEqual([]);
  });

  it.each([400, 404])("rejects Clerk %i error with 401", async (status) => {
    verify.mockRejectedValue(apiError(status));

    const response = await POST(
      mcpRequest(toolsListBody, `Bearer ${jwtToken}`),
    );

    expect(response.status).toBe(401);
    expect(fake.rows("connectedAssistant")).toEqual([]);
  });
});

describe("A4: account isolation and assistant naming", () => {
  it("reads and spends only the token owner's account and uses ASSISTANT_URL for links", async () => {
    fake.insert("search", { ownerId: "user_a", needs: needsIn("lince") });
    fake.insert("search", { ownerId: "user_b", needs: needsIn("miraflores") });
    fake.insert("assistantLimit", { ownerId: "user_a", dailyCredits: 5 });
    fake.insert("assistantLimit", { ownerId: "user_b", dailyCredits: 5 });
    fake.insert("creditEntry", {
      ownerId: "user_b",
      key: "starting",
      amount: 2,
    });

    verify.mockImplementation(async (token: string) =>
      validClaim({
        subject: token === opaqueToken("a") ? "user_a" : "user_b",
      }),
    );

    const first = await POST(
      mcpRequest(
        callToolBody("abrir_opciones", { id_operacion: "op-a" }),
        `Bearer ${opaqueToken("a")}`,
      ),
    );
    const firstText = (await readJsonRpc(first)).result?.content?.[0]?.text;
    expect(firstText).toContain("Lince");
    expect(firstText).not.toContain("Miraflores");
    expect(firstText).toContain("https://encaja.example.pe/opciones");
    expect(firstText).not.toContain("evil.test");

    const second = await POST(
      mcpRequest(
        callToolBody("abrir_opciones", { id_operacion: "op-b" }),
        `Bearer ${opaqueToken("b")}`,
      ),
    );
    const secondText = (await readJsonRpc(second)).result?.content?.[0]?.text;
    expect(secondText).toContain("Miraflores");
    expect(secondText).not.toContain("Lince");

    expect(await getBalance("user_a")).toBe(2);
    expect(await getBalance("user_b")).toBe(1);
  });

  it("records the self-declared client name sanitized and capped at 60 characters", async () => {
    verify.mockResolvedValue(validClaim({ subject: "user_1" }));
    const rawName = `  Claude\u0000\u0007 ${"x".repeat(80)}  `;

    const response = await POST(
      mcpRequest(initializeBody(rawName), `Bearer ${opaqueToken("ok")}`),
    );
    expect(response.status).toBe(200);

    const [assistant] = await listAssistants("user_1");
    expect(assistant?.name).toBe(`Claude ${"x".repeat(53)}`);
    expect(assistant?.name?.length).toBe(60);
    expect(assistant?.connected).toBe(true);
  });
});

describe("A5: disconnecting and allowing an assistant", () => {
  it("refuses a disconnected client even with a renewed token until allowed again", async () => {
    const clientA = "https://claude.example/client.json";
    const clientB = "https://chatgpt.example/client.json";
    verify.mockImplementation(async (token: string) =>
      validClaim({
        subject: "user_1",
        clientId: token === opaqueToken("other") ? clientB : clientA,
      }),
    );

    expect(
      (await POST(mcpRequest(toolsListBody, `Bearer ${opaqueToken("t1")}`)))
        .status,
    ).toBe(200);
    const [row] = await listAssistants("user_1");
    expect(row).toBeDefined();

    expect(await disconnectAssistant("user_2", row!.id)).toBe(false);
    expect(await allowAssistant("user_2", row!.id)).toBe(false);
    expect(await disconnectAssistant("user_1", row!.id)).toBe(true);

    const refused = await POST(
      mcpRequest(toolsListBody, `Bearer ${opaqueToken("t2")}`),
    );
    expect(refused.status).toBe(403);
    expect(await refused.text()).toContain("/cuenta");

    const otherClient = await POST(
      mcpRequest(toolsListBody, `Bearer ${opaqueToken("other")}`),
    );
    expect(otherClient.status).toBe(200);

    expect(await allowAssistant("user_1", row!.id)).toBe(true);
    expect(
      (await POST(mcpRequest(toolsListBody, `Bearer ${opaqueToken("t3")}`)))
        .status,
    ).toBe(200);
  });
});

describe("A6: deleted accounts", () => {
  it("refuses a deleted account at once and creates no rows", async () => {
    verify.mockResolvedValue(validClaim({ subject: "user_gone" }));
    await deleteAccountData("user_gone");

    const response = await POST(
      mcpRequest(
        callToolBody("ver_opciones"),
        `Bearer ${opaqueToken("still-valid")}`,
      ),
    );

    expect(response.status).toBe(401);
    expect(fake.rows("connectedAssistant")).toEqual([]);
    expect(fake.rows("creditEntry")).toEqual([]);
    expect(fake.rows("creditReservation")).toEqual([]);
    expect(fake.rows("deletedAccount")).toMatchObject([
      { mark: accountMark("user_gone") },
    ]);
  });
});

describe("A7: Clerk outages", () => {
  it.each([
    ["401", apiError(401)],
    ["429", apiError(429)],
    ["500", apiError(500)],
    ["network", new Error("network down")],
  ])(
    "returns 503 with Retry-After on %s error and logs no token",
    async (_, error) => {
      const spy = vi.spyOn(console, "error").mockImplementation(() => {});
      const secretToken = opaqueToken("do_not_log_me");
      verify.mockRejectedValue(error);

      const response = await POST(
        mcpRequest(callToolBody("abrir_opciones"), `Bearer ${secretToken}`),
      );

      expect(response.status).toBe(503);
      expect(response.headers.get("Retry-After")).toBe("30");
      expect(fake.rows("connectedAssistant")).toEqual([]);
      expect(fake.rows("creditEntry")).toEqual([]);
      expect(fake.rows("creditReservation")).toEqual([]);
      expect(spy.mock.calls.flat().join(" ")).not.toContain(secretToken);
      spy.mockRestore();
    },
  );
});

describe("A8: closed when off or misconfigured", () => {
  it.each([
    ["ASSISTANT_ACCESS off", "off", address, validPk],
    ["missing Clerk keys", "on", address, ""],
    ["missing ASSISTANT_URL", "on", "", validPk],
    [
      "http non-local ASSISTANT_URL",
      "on",
      "http://example.pe/api/mcp",
      validPk,
    ],
    ["wrong path", "on", "https://example.pe/mcp", validPk],
    ["trailing slash", "on", "https://example.pe/api/mcp/", validPk],
    ["query string", "on", "https://example.pe/api/mcp?x=1", validPk],
    ["hash", "on", "https://example.pe/api/mcp#top", validPk],
    ["credentials", "on", "https://user:pass@example.pe/api/mcp", validPk],
  ])(
    "returns 404 for POST, GET and DELETE with %s",
    async (_, flag, url, pk) => {
      vi.stubEnv("ASSISTANT_ACCESS", flag);
      vi.stubEnv("ASSISTANT_URL", url);
      vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", pk);
      vi.stubEnv("CLERK_SECRET_KEY", pk ? "sk_test_secret" : "");

      expect((await POST(mcpRequest(toolsListBody))).status).toBe(404);
      expect((await GET()).status).toBe(404);
      expect((await DELETE()).status).toBe(404);
    },
  );

  it("returns 405 for GET and DELETE when enabled", async () => {
    expect((await GET()).status).toBe(405);
    expect((await DELETE()).status).toBe(405);
  });
});

describe("copied key and recent use", () => {
  it("refuses a copied encaja_ key made before without calling Clerk", async () => {
    const { createHash } = await import("node:crypto");
    const token = "encaja_old_key_for_test";
    fake.insert("assistantToken", {
      ownerId: "user_key",
      tokenHash: createHash("sha256").update(token).digest("hex"),
      expiresAt: new Date(Date.now() + 86_400_000),
    });

    const response = await POST(mcpRequest(toolsListBody, `Bearer ${token}`));

    expect(response.status).toBe(401);
    expect(verify).not.toHaveBeenCalled();
    expect(fake.rows("connectedAssistant")).toEqual([]);
  });

  it("does not rewrite lastUsedAt on repeated calls within 5 minutes", async () => {
    verify.mockResolvedValue(validClaim());
    await POST(mcpRequest(toolsListBody, `Bearer ${opaqueToken("first")}`));
    const [before] = await listAssistants("user_1");

    await POST(mcpRequest(toolsListBody, `Bearer ${opaqueToken("second")}`));
    const [after] = await listAssistants("user_1");

    expect(after?.lastUsedAt).toEqual(before?.lastUsedAt);
  });
});

describe("asking for homes for sale", () => {
  async function textOf(body: unknown) {
    verify.mockResolvedValue(validClaim());
    const response = await POST(
      mcpRequest(body, `Bearer ${opaqueToken("buy")}`),
    );
    return (await readJsonRpc(response)).result?.content?.[0]?.text;
  }

  it.each(["ver_opciones", "abrir_opciones"])(
    "%s passes the choice to buy and sends rentals without it",
    async (name) => {
      fake.insert("search", { ownerId: "user_1", needs: needsIn("lince") });

      const buying = await textOf(callToolBody(name, { operacion: "compra" }));
      const asBefore = await textOf(callToolBody(name));

      expect(buying).toContain("Tu búsqueda guardada es de alquiler");
      expect(asBefore).toMatch(/Lince|Hay avisos que encajan/);
      expect(asBefore).not.toContain("guardada es de alquiler");
      expect(readShared).toHaveBeenCalledOnce();
    },
  );
});

describe("A9: minimal Clerk call and tool list", () => {
  it("sends only the token to Clerk and exposes exactly the two tools", async () => {
    verify.mockResolvedValue(validClaim());
    const token = opaqueToken("minimal");

    const response = await POST(mcpRequest(toolsListBody, `Bearer ${token}`));
    const body = await readJsonRpc(response);

    expect(verify).toHaveBeenCalledExactlyOnceWith(token);
    expect(body.result?.tools?.map((tool) => tool.name)).toEqual([
      "ver_opciones",
      "abrir_opciones",
    ]);
  });
});

describe("C1, C2, C7: tool descriptions and read-only annotation", () => {
  it("marks ver_opciones read-only and states price, lists, daily limit and ask-first on abrir_opciones", async () => {
    verify.mockResolvedValue(validClaim({ subject: "user_1" }));
    fake.insert("assistantLimit", { ownerId: "user_1", dailyCredits: 5 });

    const response = await POST(
      mcpRequest(toolsListBody, `Bearer ${opaqueToken("list")}`),
    );
    const tools = (await readJsonRpc(response)).result?.tools ?? [];
    const see = tools.find((tool) => tool.name === "ver_opciones");
    const open = tools.find((tool) => tool.name === "abrir_opciones");

    expect(see?.annotations?.readOnlyHint).toBe(true);
    expect(see?.description).toContain("homes and rooms");
    expect(see?.description).toContain(
      'Never present a room ("Habitación privada", "Habitación compartida", or "Tipo por confirmar") as a whole home.',
    );
    expect(see?.description).toContain("advertiser's condition");
    expect(open?.description).toContain("1 credit");
    expect(open?.description).toContain("10 lists");
    expect(open?.description).toContain("5 credits");
    expect(open?.description).toContain("ask them first");
    expect(open?.description).toContain(
      'Never present a room ("Habitación privada", "Habitación compartida", or "Tipo por confirmar") as a whole home.',
    );
    expect(open?.description).toContain("advertiser's condition");
  });

  it("follows changed lists and daily limit settings", async () => {
    verify.mockResolvedValue(validClaim({ subject: "user_1" }));
    fake.insert("assistantLimit", { ownerId: "user_1", dailyCredits: 1 });
    const real = creditsConfigModule.creditsConfig();
    const spy = vi
      .spyOn(creditsConfigModule, "creditsConfig")
      .mockReturnValue({ ...real, assistantLists: 4 });

    try {
      const response = await POST(
        mcpRequest(toolsListBody, `Bearer ${opaqueToken("changed")}`),
      );
      const open = (await readJsonRpc(response)).result?.tools?.find(
        (tool) => tool.name === "abrir_opciones",
      );

      expect(open?.description).toContain("4 lists");
      expect(open?.description).toContain("daily limit is 1 credit.");

      fake.rows("assistantLimit")[0]!.dailyCredits = 0;
      const zeroResponse = await POST(
        mcpRequest(toolsListBody, `Bearer ${opaqueToken("zero")}`),
      );
      const zeroOpen = (await readJsonRpc(zeroResponse)).result?.tools?.find(
        (tool) => tool.name === "abrir_opciones",
      );

      expect(zeroOpen?.description).toContain("daily limit is 0 credits");
      expect(zeroOpen?.description).toContain("cannot spend credits");
    } finally {
      spy.mockRestore();
    }
  });
});
