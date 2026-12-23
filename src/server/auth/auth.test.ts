import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireUser, UnauthenticatedError } from ".";

const { clerkAuth } = vi.hoisted(() => ({ clerkAuth: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: clerkAuth }));

function setKeys(publishableKey: string, secretKey: string) {
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", publishableKey);
  vi.stubEnv("CLERK_SECRET_KEY", secretKey);
}

describe("requireUser", () => {
  beforeEach(() => {
    clerkAuth.mockReset();
    setKeys("", "");
    vi.stubEnv("AUTH_DEV_USER_ID", "");
  });

  it("returns the Clerk account when signed in", async () => {
    setKeys("publishable", "secret");
    clerkAuth.mockResolvedValue({ userId: "user_1" });
    await expect(requireUser()).resolves.toEqual({ id: "user_1" });
  });

  it("denies access when Clerk has no session, even with a development user set", async () => {
    setKeys("publishable", "secret");
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_DEV_USER_ID", "dev_1");
    clerkAuth.mockResolvedValue({ userId: null });
    await expect(requireUser()).rejects.toBeInstanceOf(UnauthenticatedError);
  });

  it("denies access when Clerk is not configured", async () => {
    vi.stubEnv("NODE_ENV", "development");
    await expect(requireUser()).rejects.toBeInstanceOf(UnauthenticatedError);
  });

  it("uses the development user under next dev", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_DEV_USER_ID", "dev_1");
    await expect(requireUser()).resolves.toEqual({ id: "dev_1" });
  });

  it("ignores the development user in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_DEV_USER_ID", "dev_1");
    await expect(requireUser()).rejects.toBeInstanceOf(UnauthenticatedError);
  });

  it("fails when only one Clerk key is set", async () => {
    setKeys("publishable", "");
    await expect(requireUser()).rejects.toThrow("Set both");
  });
});
