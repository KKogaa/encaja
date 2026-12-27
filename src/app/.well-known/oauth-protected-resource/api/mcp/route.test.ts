// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const devPk = `pk_test_${Buffer.from("smiling-fox-12.clerk.accounts.dev$").toString("base64")}`;
const livePk = `pk_live_${Buffer.from("clerk.encaja.example.pe$").toString("base64")}`;

beforeEach(() => {
  vi.stubEnv("ASSISTANT_ACCESS", "on");
  vi.stubEnv("ASSISTANT_URL", "https://encaja.example.pe/api/mcp");
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", devPk);
  vi.stubEnv("CLERK_SECRET_KEY", "sk_test_secret");
});

describe("GET /.well-known/oauth-protected-resource/api/mcp", () => {
  it("returns the exact configured resource regardless of request host", async () => {
    const response = GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      resource: "https://encaja.example.pe/api/mcp",
      authorization_servers: ["https://smiling-fox-12.clerk.accounts.dev"],
      scopes_supported: ["openid"],
      bearer_methods_supported: ["header"],
    });
  });

  it("decodes live publishable keys", async () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", livePk);

    const body = (await GET().json()) as { authorization_servers: string[] };
    expect(body.authorization_servers).toEqual([
      "https://clerk.encaja.example.pe",
    ]);
  });

  it.each([
    ["ASSISTANT_ACCESS off", "off", "https://encaja.example.pe/api/mcp", devPk],
    ["no Clerk keys", "on", "https://encaja.example.pe/api/mcp", ""],
    ["missing ASSISTANT_URL", "on", "", devPk],
    [
      "invalid ASSISTANT_URL",
      "on",
      "https://encaja.example.pe/api/mcp/",
      devPk,
    ],
  ])("returns 404 when %s", (_, flag, url, pk) => {
    vi.stubEnv("ASSISTANT_ACCESS", flag);
    vi.stubEnv("ASSISTANT_URL", url);
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", pk);
    vi.stubEnv("CLERK_SECRET_KEY", pk ? "sk_test_secret" : "");

    expect(GET().status).toBe(404);
  });
});
