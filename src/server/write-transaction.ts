import "server-only";
import { randomInt } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/server/db";

type Change<Result> = (db: Prisma.TransactionClient) => Promise<Result>;

const busyRepeats = 5;
const pauseMs = { from: 20, to: 100 };

function isBusy(error: unknown): boolean {
  return error instanceof Error && error.message.includes("SQLITE_BUSY");
}

async function takeWriteLock(db: Prisma.TransactionClient): Promise<void> {
  await db.$executeRaw`UPDATE districts SET slug = slug WHERE false`;
}

function writeOnce<Result>(change: Change<Result>): Promise<Result> {
  return getDb().$transaction(async (db) => {
    await takeWriteLock(db);
    return change(db);
  });
}

async function writeWithRepeats<Result>(
  change: Change<Result>,
  repeatsLeft: number,
): Promise<Result> {
  try {
    return await writeOnce(change);
  } catch (error) {
    if (!repeatsLeft || !isBusy(error)) throw error;
  }
  await pause(randomInt(pauseMs.from, pauseMs.to + 1));
  return writeWithRepeats(change, repeatsLeft - 1);
}

export async function inWriteTransaction<Result>(
  change: Change<Result>,
): Promise<Result> {
  return writeWithRepeats(change, busyRepeats);
}
