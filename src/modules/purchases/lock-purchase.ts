import "server-only";
import type { Prisma } from "@/generated/prisma/client";

export async function lockPurchase(db: Prisma.TransactionClient, id: string) {
  await db.$executeRaw`SELECT id FROM purchases WHERE id = ${id} FOR UPDATE`;
  return db.purchase.findUnique({ where: { id }, include: { refund: true } });
}

export type LockedPurchase = NonNullable<
  Awaited<ReturnType<typeof lockPurchase>>
>;
