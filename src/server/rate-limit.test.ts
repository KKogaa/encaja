import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "../../tests/fake-db";
import { takeTurn, visitorKey } from "./rate-limit";

const fake = fakeDb();

vi.mock("@/server/db", () => ({ getDb: () => fake.db }));

describe("visitorKey", () => {
  it("hashes the address and never returns it", () => {
    const headers = new Headers({ "x-vercel-forwarded-for": "203.0.113.10" });
    const key = visitorKey(headers);

    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(key).not.toContain("203.0.113.10");
  });

  it("prefers x-vercel-forwarded-for over x-forwarded-for", () => {
    const a = visitorKey(
      new Headers({
        "x-vercel-forwarded-for": "203.0.113.10",
        "x-forwarded-for": "198.51.100.1",
      }),
    );
    const b = visitorKey(
      new Headers({
        "x-vercel-forwarded-for": "203.0.113.10",
        "x-forwarded-for": "192.0.2.5",
      }),
    );

    expect(a).toBe(b);
  });

  it("uses the first address of x-forwarded-for when vercel header is absent", () => {
    const a = visitorKey(
      new Headers({ "x-forwarded-for": "198.51.100.1, 10.0.0.1" }),
    );
    const b = visitorKey(
      new Headers({ "x-forwarded-for": "198.51.100.1, 10.0.0.2" }),
    );

    expect(a).toBe(b);
  });

  it("groups IPv6 addresses in the same /64 prefix", () => {
    const a = visitorKey(
      new Headers({
        "x-vercel-forwarded-for": "2001:db8:abcd:0012::1",
      }),
    );
    const b = visitorKey(
      new Headers({
        "x-vercel-forwarded-for": "2001:0db8:abcd:12:ffff:9999:8888:7777",
      }),
    );
    const c = visitorKey(
      new Headers({
        "x-vercel-forwarded-for": "2001:db8:abcd:0013::1",
      }),
    );

    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it("unwraps IPv4-mapped IPv6 addresses to their IPv4 bucket", () => {
    const plain = visitorKey(
      new Headers({ "x-vercel-forwarded-for": "203.0.113.10" }),
    );
    const mappedDotted = visitorKey(
      new Headers({ "x-vercel-forwarded-for": "::ffff:203.0.113.10" }),
    );
    const mappedHex = visitorKey(
      new Headers({ "x-vercel-forwarded-for": "0:0:0:0:0:ffff:cb00:710a" }),
    );
    const other = visitorKey(
      new Headers({ "x-vercel-forwarded-for": "::ffff:198.51.100.20" }),
    );

    expect(mappedDotted).toBe(plain);
    expect(mappedHex).toBe(plain);
    expect(other).not.toBe(plain);
  });

  it("falls back to one shared key when no header is present", () => {
    const a = visitorKey(new Headers());
    const b = visitorKey(new Headers({ "x-forwarded-for": "   " }));

    expect(a).toBe(b);
  });
});

describe("takeTurn", () => {
  const start = new Date("2026-12-26T12:00:10.000Z");

  beforeEach(() => {
    fake.reset();
  });

  it("enforces per-minute, per-day, and global limits", async () => {
    const limits = (who: string) => [
      { scope: "chat:min", who, max: 2, seconds: 60 },
      { scope: "chat:day", who, max: 3, seconds: 86_400 },
      { scope: "chat:all", max: 4, seconds: 86_400 },
    ];

    expect(await takeTurn(limits("v1"), start)).toEqual({ ok: true });
    expect(await takeTurn(limits("v1"), start)).toEqual({ ok: true });
    expect(await takeTurn(limits("v1"), start)).toEqual({
      ok: false,
      retryAfterSeconds: 50,
    });

    const nextMinute = new Date("2026-12-26T12:01:10.000Z");
    expect(await takeTurn(limits("v1"), nextMinute)).toEqual({ ok: true });
    expect(await takeTurn(limits("v1"), nextMinute)).toEqual({
      ok: false,
      retryAfterSeconds: 43_130,
    });

    expect(await takeTurn(limits("v2"), nextMinute)).toEqual({ ok: true });
    expect(await takeTurn(limits("v3"), nextMinute)).toEqual({
      ok: false,
      retryAfterSeconds: 43_130,
    });
  });

  it("does not increment any counter when one limit is already full", async () => {
    const full = { scope: "chat:min", who: "v1", max: 1, seconds: 60 };
    const roomy = { scope: "chat:day", who: "v1", max: 10, seconds: 86_400 };
    const everyone = { scope: "chat:all", max: 100, seconds: 86_400 };

    expect(await takeTurn([full, roomy, everyone], start)).toEqual({
      ok: true,
    });
    expect(await takeTurn([full, roomy, everyone], start)).toEqual({
      ok: false,
      retryAfterSeconds: 50,
    });

    const rows = fake.rows("rateLimitCount");
    expect(rows.find((r) => String(r.key).startsWith("chat:day:"))?.count).toBe(
      1,
    );
    expect(rows.find((r) => String(r.key).startsWith("chat:all:"))?.count).toBe(
      1,
    );
  });

  it("deletes expired rows and starts a fresh window", async () => {
    fake.insert("rateLimitCount", {
      key: "chat:min:0:old",
      count: 5,
      expiresAt: new Date("2026-12-26T11:59:59.000Z"),
    });

    const result = await takeTurn(
      [{ scope: "chat:min", who: "v1", max: 1, seconds: 60 }],
      start,
    );

    expect(result).toEqual({ ok: true });
    expect(
      fake.rows("rateLimitCount").find((row) => row.key === "chat:min:0:old"),
    ).toBeUndefined();
  });

  it("never stores a raw IP address in the database", async () => {
    const who = visitorKey(
      new Headers({ "x-vercel-forwarded-for": "203.0.113.42" }),
    );
    await takeTurn([{ scope: "chat:min", who, max: 5, seconds: 60 }], start);

    const keys = fake.rows("rateLimitCount").map((row) => String(row.key));
    expect(keys).toHaveLength(1);
    expect(keys[0]).not.toContain("203.0.113.42");
  });
});
