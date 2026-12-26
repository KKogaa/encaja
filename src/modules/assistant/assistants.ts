import "server-only";
import { isAccountDeleted } from "@/modules/account/data";
import { getDb } from "@/server/db";
import { inWriteTransaction } from "@/server/write-transaction";
import { assistantConfig } from "./config";

export type ConnectedAssistant = {
  id: string;
  clientId: string;
  name?: string;
  connected: boolean;
  lastUsedAt: Date;
};

export type Admission = "allowed" | "disconnected" | "deleted";

function isRecentUse(lastUsedAt: Date): boolean {
  const windowMs = assistantConfig().lastUseMinutes * 60_000;
  return Date.now() - lastUsedAt.getTime() < windowMs;
}

function cleanName(raw: string): string {
  const printable = Array.from(raw)
    .filter((char) => {
      const code = char.codePointAt(0) ?? 0;
      return code >= 0x20 && (code < 0x7f || code > 0x9f);
    })
    .join("")
    .trim();
  return Array.from(printable)
    .slice(0, assistantConfig().maxNameLength)
    .join("");
}

export async function admitAssistant(
  ownerId: string,
  clientId: string,
): Promise<Admission> {
  const existing = await getDb().connectedAssistant.findUnique({
    where: { ownerId_clientId: { ownerId, clientId } },
  });
  if (existing && !existing.disconnectedAt && isRecentUse(existing.lastUsedAt))
    return "allowed";

  return inWriteTransaction(async (db) => {
    if (await isAccountDeleted(db, ownerId)) return "deleted";
    const current = await db.connectedAssistant.findUnique({
      where: { ownerId_clientId: { ownerId, clientId } },
    });
    if (current?.disconnectedAt) return "disconnected";
    const lastUsedAt = new Date();
    await db.connectedAssistant.upsert({
      where: { ownerId_clientId: { ownerId, clientId } },
      create: { ownerId, clientId, lastUsedAt },
      update: { lastUsedAt },
    });
    return "allowed";
  });
}

export async function nameAssistant(
  ownerId: string,
  clientId: string,
  name: string,
): Promise<void> {
  const cleaned = cleanName(name);
  if (!cleaned) return;
  await getDb().connectedAssistant.updateMany({
    where: { ownerId, clientId },
    data: { name: cleaned },
  });
}

export async function listAssistants(
  ownerId: string,
): Promise<ConnectedAssistant[]> {
  const rows = await getDb().connectedAssistant.findMany({
    where: { ownerId },
    orderBy: { lastUsedAt: "desc" },
  });
  return rows.map(({ id, clientId, name, disconnectedAt, lastUsedAt }) => ({
    id,
    clientId,
    ...(name ? { name } : {}),
    connected: disconnectedAt === null,
    lastUsedAt,
  }));
}

export async function disconnectAssistant(
  ownerId: string,
  id: string,
): Promise<boolean> {
  const { count } = await getDb().connectedAssistant.updateMany({
    where: { id, ownerId },
    data: { disconnectedAt: new Date() },
  });
  return count > 0;
}

export async function allowAssistant(
  ownerId: string,
  id: string,
): Promise<boolean> {
  const { count } = await getDb().connectedAssistant.updateMany({
    where: { id, ownerId },
    data: { disconnectedAt: null },
  });
  return count > 0;
}
