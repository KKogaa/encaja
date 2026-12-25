import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { addPurchasedCredits } from "@/modules/credits/data";
import { getDb } from "@/server/db";
import type {
  Notice,
  PaymentProvider,
  PaymentStatus,
} from "@/server/payments/provider";
import { inWriteTransaction } from "@/server/write-transaction";
import { lockPurchase, type LockedPurchase } from "./lock-purchase";
import { closeRefund } from "./refunds";
import type { Pack, PaymentState, Purchase, RefundState } from "./schema";

const shown = {
  id: true,
  credits: true,
  priceInCentimos: true,
  status: true,
  createdAt: true,
  paidAt: true,
  refund: { select: { status: true } },
} as const;

const afterPayment: Record<
  PaymentState,
  Record<PaymentStatus, PaymentState>
> = {
  pending: { paid: "paid", failed: "failed" },
  failed: { paid: "paid", failed: "failed" },
  paid: { paid: "paid", failed: "paid" },
};

export async function startPurchase(
  ownerId: string,
  pack: Pack,
  provider: PaymentProvider,
  origin: string,
): Promise<string | undefined> {
  const { id } = await inWriteTransaction((db) =>
    db.purchase.create({ data: { ownerId, ...pack } }),
  );
  try {
    const { checkoutUrl, providerReference } = await provider.startPurchase({
      purchaseId: id,
      amountInCentimos: pack.priceInCentimos,
      currency: "PEN",
      returnUrl: new URL(`/compras/${id}`, origin).href,
    });
    await inWriteTransaction((db) =>
      db.purchase.update({ where: { id }, data: { providerReference } }),
    );
    return checkoutUrl;
  } catch (error) {
    console.error("The payment cannot be started", error);
    await inWriteTransaction((db) =>
      db.purchase.updateMany({
        where: { id, status: "pending" },
        data: { status: "failed" },
      }),
    );
    return undefined;
  }
}

async function closePayment(
  db: Prisma.TransactionClient,
  purchase: LockedPurchase,
  status: PaymentStatus,
): Promise<void> {
  const next = afterPayment[purchase.status][status];
  if (next === purchase.status) return;
  const paidAt = next === "paid" ? new Date() : null;
  await db.purchase.update({
    where: { id: purchase.id },
    data: { status: next, paidAt },
  });
  if (next === "paid") await addPurchasedCredits(db, purchase);
}

export async function applyNotice({
  noticeId,
  purchaseId,
  status,
}: Notice): Promise<void> {
  await inWriteTransaction(async (db) => {
    const purchase = await lockPurchase(db, purchaseId);
    if (!purchase) {
      console.warn("A payment notice has no purchase", purchaseId);
      return;
    }
    const id = noticeId;
    if (await db.paymentNotice.findUnique({ where: { id } })) return;
    await db.paymentNotice.create({ data: { id, purchaseId } });
    if (status === "refunded" || status === "refund_failed")
      await closeRefund(db, purchase, status);
    else await closePayment(db, purchase, status);
  });
}

function toPurchase({
  refund,
  status,
  ...purchase
}: Omit<Purchase, "status"> & {
  status: PaymentState;
  refund: { status: RefundState } | null;
}): Purchase {
  return {
    ...purchase,
    status: refund ? `refund_${refund.status}` : status,
  };
}

export async function findOwnPurchase(
  ownerId: string,
  id: string,
): Promise<Purchase | null> {
  const purchase = await getDb().purchase.findFirst({
    where: { id, ownerId },
    select: shown,
  });
  return purchase && toPurchase(purchase);
}

export async function listOwnPurchases(ownerId: string): Promise<Purchase[]> {
  const purchases = await getDb().purchase.findMany({
    where: { ownerId },
    orderBy: { createdAt: "desc" },
    select: shown,
  });
  return purchases.map(toPurchase);
}
