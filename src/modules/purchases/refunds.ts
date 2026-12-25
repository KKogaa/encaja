import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import {
  lockUnspentCredits,
  removeRefundedCredits,
} from "@/modules/credits/ledger";
import { getDb } from "@/server/db";
import {
  RefundRefusedError,
  type PaymentProvider,
  type RefundResult,
} from "@/server/payments/provider";
import { inWriteTransaction } from "@/server/write-transaction";
import { lockPurchase, type LockedPurchase } from "./lock-purchase";
import type { RefundState } from "./schema";

export type RefundRefusal =
  "not_found" | "not_paid" | "already_refunded" | "spent";

export type RefundOutcome =
  "requested" | "unconfirmed" | "failed" | RefundRefusal;

type Opened =
  { status: "open"; providerReference: string } | { status: RefundRefusal };

const afterRefund: Record<RefundState, Record<RefundResult, RefundState>> = {
  pending: { refunded: "completed", refund_failed: "failed" },
  failed: { refunded: "completed", refund_failed: "failed" },
  completed: { refunded: "completed", refund_failed: "completed" },
};

async function openRefund(purchaseId: string): Promise<Opened> {
  return inWriteTransaction(async (db) => {
    const purchase = await lockPurchase(db, purchaseId);
    if (!purchase) return { status: "not_found" };
    const { status, providerReference, refund } = purchase;
    if (status !== "paid" || !providerReference) return { status: "not_paid" };
    if (refund?.status === "completed") return { status: "already_refunded" };
    if (refund?.status === "pending")
      return { status: "open", providerReference };
    if (!(await lockUnspentCredits(db, purchase))) return { status: "spent" };
    await db.refund.upsert({
      where: { purchaseId },
      create: { purchaseId },
      update: { status: "pending" },
    });
    return { status: "open", providerReference };
  });
}

export async function approveRefund(
  purchaseId: string,
  provider: PaymentProvider,
): Promise<RefundOutcome> {
  const opened = await openRefund(purchaseId);
  if (opened.status !== "open") return opened.status;
  const { providerReference } = opened;
  try {
    await provider.refund({ purchaseId, providerReference });
    return "requested";
  } catch (error) {
    console.error("The refund cannot be requested", purchaseId, error);
    if (!(error instanceof RefundRefusedError)) return "unconfirmed";
    await inWriteTransaction((db) =>
      db.refund.updateMany({
        where: { purchaseId, status: "pending" },
        data: { status: "failed" },
      }),
    );
    return "failed";
  }
}

export async function closeRefund(
  db: Prisma.TransactionClient,
  purchase: LockedPurchase,
  result: RefundResult,
): Promise<void> {
  const { id, refund } = purchase;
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
  if (next === "completed") await removeRefundedCredits(db, purchase);
  else console.error("A refund failed", id);
}

export async function listOpenRefunds() {
  return getDb().refund.findMany({
    where: { status: { not: "completed" } },
    orderBy: { updatedAt: "asc" },
    select: {
      purchaseId: true,
      status: true,
      updatedAt: true,
      purchase: { select: { credits: true, priceInCentimos: true } },
    },
  });
}
