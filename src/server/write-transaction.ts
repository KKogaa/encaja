import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/server/db";

export async function inWriteTransaction<Result>(
  change: (db: Prisma.TransactionClient) => Promise<Result>,
): Promise<Result> {
  return getDb().$transaction(async (db) => {
    await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('encaja_writes', 0))`;
    return change(db);
  });
}
