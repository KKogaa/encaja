import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { inWriteTransaction } from "./write-transaction";

export type Limit = {
  scope: string;
  who?: string;
  max: number;
  seconds: number;
};

export type TurnResult =
  { ok: true } | { ok: false; retryAfterSeconds: number };

const processKey = randomBytes(32);

function hmacKey(): string | Buffer {
  return process.env.TURSO_AUTH_TOKEN || processKey;
}

function expandIpv6(address: string): string[] {
  const withoutZone = address.split("%")[0] ?? address;
  const [leftRaw, rightRaw] = withoutZone.split("::");
  const left = leftRaw ? leftRaw.split(":").filter(Boolean) : [];
  if (rightRaw === undefined) return left;
  const right = rightRaw ? rightRaw.split(":").filter(Boolean) : [];
  const missing = Math.max(0, 8 - left.length - right.length);
  return [...left, ...Array<string>(missing).fill("0"), ...right];
}

function normalizeAddress(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return "unknown";
  const withoutBrackets =
    trimmed.startsWith("[") && trimmed.endsWith("]")
      ? trimmed.slice(1, -1)
      : trimmed;
  const kind = isIP(withoutBrackets.split("%")[0] ?? withoutBrackets);
  if (kind === 4) return withoutBrackets;
  if (kind === 6) {
    const groups = expandIpv6(withoutBrackets).slice(0, 4);
    return `${groups.map((part) => part.padStart(4, "0")).join(":")}/64`;
  }
  return "unknown";
}

function firstAddress(header: string | null): string | undefined {
  if (!header) return undefined;
  const first = header.split(",")[0]?.trim();
  return first || undefined;
}

export function visitorKey(headers: Headers): string {
  const raw =
    firstAddress(headers.get("x-vercel-forwarded-for")) ??
    firstAddress(headers.get("x-forwarded-for")) ??
    "unknown";
  const address = normalizeAddress(raw);
  return createHmac("sha256", hmacKey())
    .update(`rate-limit:${address}`)
    .digest("hex");
}

function windowFor(limit: Limit, nowMs: number) {
  const windowMs = limit.seconds * 1000;
  const windowStart = Math.floor(nowMs / windowMs) * windowMs;
  const endsAt = windowStart + windowMs;
  return {
    key: `${limit.scope}:${windowStart}:${limit.who ?? "all"}`,
    expiresAt: new Date(endsAt),
    retryAfterSeconds: Math.max(1, Math.ceil((endsAt - nowMs) / 1000)),
  };
}

export async function takeTurn(
  limits: Limit[],
  now: Date = new Date(),
): Promise<TurnResult> {
  const nowMs = now.getTime();
  return inWriteTransaction(async (db) => {
    await db.rateLimitCount.deleteMany({
      where: { expiresAt: { lte: now } },
    });
    const entries = await Promise.all(
      limits.map(async (limit) => {
        const window = windowFor(limit, nowMs);
        const existing = await db.rateLimitCount.findUnique({
          where: { key: window.key },
        });
        return { limit, window, count: existing?.count ?? 0 };
      }),
    );
    const blocked = entries.filter(({ limit, count }) => count >= limit.max);
    if (blocked.length > 0) {
      const retryAfterSeconds = Math.max(
        ...blocked.map(({ window }) => window.retryAfterSeconds),
      );
      return { ok: false, retryAfterSeconds };
    }
    await Promise.all(
      entries.map(({ window, count }) =>
        count === 0
          ? db.rateLimitCount.create({
              data: { key: window.key, count: 1, expiresAt: window.expiresAt },
            })
          : db.rateLimitCount.update({
              where: { key: window.key },
              data: { count: count + 1, expiresAt: window.expiresAt },
            }),
      ),
    );
    return { ok: true };
  });
}
