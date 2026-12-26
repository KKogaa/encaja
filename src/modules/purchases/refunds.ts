import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import {
  hasUnspentCredits,
  notChargedBack,
  removeRefundedCredits,
} from "@/modules/credits/ledger";
import { getDb } from "@/server/db";
import {
  RefundRefusedError,
  type PaymentProvider,
  type RefundResult,
} from "@/server/payments/provider";
import { inWriteTransaction } from "@/server/write-transaction";
import { findPurchase, type FoundPurchase } from "./find-purchase";
import type { Purchase, RefundState } from "./schema";

export type RefundRefusal =
  "not_found" | "not_paid" | "charged_back" | "already_refunded" | "spent";

export type RefundOutcome =
  "requested" | "unconfirmed" | "failed" | RefundRefusal;

type Opened =
  | { status: "open"; providerReference: string; attempt: number }
  | { status: RefundRefusal };

const afterRefund: Record<RefundState, Record<RefundResult, RefundState>> = {
  pending: { refunded: "completed", refund_failed: "failed" },
  failed: { refunded: "completed", refund_failed: "failed" },
  completed: { refunded: "completed", refund_failed: "completed" },
};

async function openRefund(purchaseId: string): Promise<Opened> {
  return inWriteTransaction(async (db) => {
    const purchase = await findPurchase(db, purchaseId);
    if (!purchase) return { status: "not_found" };
    const { status, providerReference, refund, chargeback } = purchase;
    if (status !== "paid" || !providerReference) return { status: "not_paid" };
    if (chargeback?.status === "charged_back")
      return { status: "charged_back" };
    if (refund?.status === "completed") return { status: "already_refunded" };
    if (refund?.status === "pending")
      return { status: "open", providerReference, attempt: refund.attempt };
    if (!(await hasUnspentCredits(db, purchase))) return { status: "spent" };
    const attempt = (refund?.attempt ?? 0) + 1;
    await db.refund.upsert({
      where: { purchaseId },
      create: { purchaseId, attempt },
      update: { status: "pending", attempt },
    });
    return { status: "open", providerReference, attempt };
  });
}

export async function canBeRefunded(
  ownerId: string,
  { status, credits }: Purchase,
): Promise<boolean> {
  return status === "paid" && hasUnspentCredits(getDb(), { ownerId, credits });
}

export async function approveRefund(
  purchaseId: string,
  provider: PaymentProvider,
): Promise<RefundOutcome> {
  const opened = await openRefund(purchaseId);
  if (opened.status !== "open") return opened.status;
  const { providerReference, attempt } = opened;
  try {
    await provider.refund({ purchaseId, providerReference, attempt });
    return "requested";
  } catch (error) {
    console.error("The refund cannot be requested", purchaseId, error);
    if (!(error instanceof RefundRefusedError)) return "unconfirmed";
    await inWriteTransaction((db) =>
      db.refund.updateMany({
        where: { purchaseId, attempt, status: "pending" },
        data: { status: "failed" },
      }),
    );
    return "failed";
  }
}

export async function closeRefund(
  db: Prisma.TransactionClient,
  purchase: FoundPurchase,
  result: RefundResult,
): Promise<void> {
  const { id, refund, chargeback } = purchase;
  if (!refund) {
    console.warn("A refund notice has no approved refund", id);
    return;
  }
  const next = afterRefund[refund.status][result];
  if (next === refund.status) return;
  await db.refund.update({
    where: { purchaseId: id },
    data: { status: next },
  });
  if (next !== "completed") console.error("A refund failed", id);
  else if (chargeback?.status !== "charged_back")
    await removeRefundedCredits(db, purchase);
}

export async function listOpenRefunds() {
  return getDb().refund.findMany({
    where: { status: { not: "completed" }, purchase: notChargedBack },
    orderBy: { updatedAt: "asc" },
    select: {
      purchaseId: true,
      status: true,
      updatedAt: true,
      purchase: { select: { credits: true, priceInCentimos: true } },
    },
  });
}

export async function listPartialRefunds() {
  return getDb().purchase.findMany({
    where: {
      partiallyRefundedAt: { not: null },
      OR: [{ refund: null }, { refund: { status: { not: "completed" } } }],
    },
    orderBy: { partiallyRefundedAt: "asc" },
    select: {
      id: true,
      status: true,
      credits: true,
      priceInCentimos: true,
      partiallyRefundedAt: true,
    },
  });
}
