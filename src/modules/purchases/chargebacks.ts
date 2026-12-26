import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import {
  removeChargedBackCredits,
  returnChargedBackCredits,
} from "@/modules/credits/ledger";
import type { FoundPurchase } from "./find-purchase";

export async function openChargeback(
  db: Prisma.TransactionClient,
  purchase: FoundPurchase,
): Promise<void> {
  const { id, status, refund, chargeback } = purchase;
  if (chargeback) return;
  await db.chargeback.create({ data: { purchaseId: id } });
  if (status === "paid" && refund?.status !== "completed")
    await removeChargedBackCredits(db, purchase);
}

export async function reimburseChargeback(
  db: Prisma.TransactionClient,
  purchase: FoundPurchase,
): Promise<void> {
  const { id: purchaseId, status, refund } = purchase;
  if (status !== "paid")
    console.error("A reimbursed purchase never got its credits", purchaseId);
  await db.chargeback.upsert({
    where: { purchaseId },
    create: { purchaseId, status: "reimbursed" },
    update: { status: "reimbursed" },
  });
  if (refund?.status !== "completed")
    await returnChargedBackCredits(db, purchase);
}
