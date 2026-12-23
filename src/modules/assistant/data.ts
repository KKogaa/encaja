import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { getDb } from "@/server/db";
import { assistantConfig } from "./config";
import type { Connection, NewToken } from "./schema";

function hashOf(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createToken(ownerId: string): Promise<NewToken> {
  const token = `encaja_${randomBytes(32).toString("base64url")}`;
  const expiresAt = new Date();
  expiresAt.setUTCDate(expiresAt.getUTCDate() + assistantConfig().tokenDays);
  const stored = { tokenHash: hashOf(token), expiresAt };
  await getDb().assistantToken.upsert({
    where: { ownerId },
    create: { ownerId, ...stored },
    update: stored,
  });
  return { token, expiresAt };
}

export async function revokeToken(ownerId: string): Promise<void> {
  await getDb().assistantToken.deleteMany({ where: { ownerId } });
}

export async function getConnection(ownerId: string): Promise<Connection> {
  const row = await getDb().assistantToken.findUnique({ where: { ownerId } });
  if (!row) return { status: "none" };
  const { expiresAt } = row;
  return { status: expiresAt > new Date() ? "active" : "expired", expiresAt };
}

export async function findTokenOwner(
  authorization: string | null,
): Promise<string | undefined> {
  const token = authorization?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return undefined;
  const row = await getDb().assistantToken.findUnique({
    where: { tokenHash: hashOf(token), expiresAt: { gt: new Date() } },
  });
  return row?.ownerId;
}
