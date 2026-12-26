import "server-only";
import type { Prisma } from "@/generated/prisma/client";

export function findPurchase(db: Prisma.TransactionClient, id: string) {
  return db.purchase.findUnique({
    where: { id },
    include: { refund: true, chargeback: true },
  });
}

export type FoundPurchase = NonNullable<
  Awaited<ReturnType<typeof findPurchase>>
>;
