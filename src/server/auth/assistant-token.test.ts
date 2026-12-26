// @vitest-environment node
import { ClerkAPIResponseError } from "@clerk/nextjs/errors";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authorizationServer, verifyAssistantToken } from "./assistant-token";

const { verify } = vi.hoisted(() => ({ verify: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({
  clerkClient: async () => ({ idPOAuthAccessToken: { verify } }),
}));

const address = "https://encaja.example.pe/api/mcp";
const apiError = (status: number) =>
  new ClerkAPIResponseError("Clerk error", { data: [], status });

const validResponse = (overrides: Record<string, unknown> = {}) => ({
  subject: "user_1",
  clientId: "https://claude.example/client.json",
  revoked: false,
  expired: false,
  aud: address,
  ...overrides,
});

beforeEach(() => {
  verify.mockReset();
});

describe("authorizationServer", () => {
  it("decodes test and live publishable keys", () => {
    const dev = `pk_test_${Buffer.from("foo.clerk.accounts.dev$").toString("base64")}`;
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", dev);
    expect(authorizationServer()).toBe("https://foo.clerk.accounts.dev");

    const live = `pk_live_${Buffer.from("clerk.encaja.pe$").toString("base64")}`;
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", live);
    expect(authorizationServer()).toBe("https://clerk.encaja.pe");
  });

  it.each([
    "",
    "publishable",
    `pk_test_${Buffer.from("no-dollar").toString("base64")}`,
  ])("throws on invalid key %j", (key) => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", key);
    expect(() => authorizationServer()).toThrow(
      "Invalid NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
    );
  });
});

describe("verifyAssistantToken", () => {
  it("accepts opaque and JWT tokens with matching string or array audience", async () => {
    verify.mockResolvedValue(validResponse({ aud: address }));
    expect(await verifyAssistantToken("oat_abc123", address)).toEqual({
      userId: "user_1",
      clientId: "https://claude.example/client.json",
    });

    verify.mockResolvedValue(
      validResponse({ aud: ["https://other", address] }),
    );
    expect(await verifyAssistantToken("a.b.c", address)).toEqual({
      userId: "user_1",
      clientId: "https://claude.example/client.json",
    });
  });

  it.each(["", "oat_", "not-a-token", "a.b", `oat_${"a".repeat(4096)}`])(
    "rejects impossible token shape without calling Clerk: %s",
    async (token) => {
      expect(await verifyAssistantToken(token, address)).toBeUndefined();
      expect(verify).not.toHaveBeenCalled();
    },
  );

  it.each([400, 404])("returns undefined on Clerk %i", async (status) => {
    verify.mockRejectedValue(apiError(status));
    expect(await verifyAssistantToken("oat_bad", address)).toBeUndefined();
  });

  it.each([apiError(401), apiError(429), apiError(500), new Error("down")])(
    "rethrows non-token errors",
    async (error) => {
      verify.mockRejectedValue(error);
      await expect(verifyAssistantToken("oat_ok", address)).rejects.toBe(error);
    },
  );
});
