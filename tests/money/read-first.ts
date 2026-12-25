import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/server/db";

export async function inWriteTransaction<Result>(
  change: (db: Prisma.TransactionClient) => Promise<Result>,
): Promise<Result> {
  return getDb().$transaction((db) => change(db));
}
