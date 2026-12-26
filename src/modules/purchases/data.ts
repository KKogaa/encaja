import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { addPurchasedCredits } from "@/modules/credits/data";
import { getDb } from "@/server/db";
import {
  mercadoPagoConfig,
  mercadoPagoOrderId,
} from "@/server/payments/mercado-pago-config";
import type {
  Notice,
  PaymentProvider,
  PaymentStatus,
} from "@/server/payments/provider";
import { inWriteTransaction } from "@/server/write-transaction";
import { findPurchase, type FoundPurchase } from "./find-purchase";
import { closeRefund } from "./refunds";
import {
  readPaymentMethod,
  readReturnPath,
  type Pack,
  type PaymentState,
  type Purchase,
  type RefundState,
  type ReturnPath,
} from "./schema";

const shown = {
  id: true,
  credits: true,
  priceInCentimos: true,
  status: true,
  createdAt: true,
  paidAt: true,
  returnPath: true,
  providerReference: true,
  paymentMethod: true,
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
  {
    payerEmail,
    returnPath,
  }: { payerEmail?: string; returnPath?: ReturnPath } = {},
): Promise<string | undefined> {
  const { id } = await inWriteTransaction((db) =>
    db.purchase.create({ data: { ownerId, ...pack, returnPath } }),
  );
  try {
    const { checkoutUrl, providerReference } = await provider.startPurchase({
      purchaseId: id,
      amountInCentimos: pack.priceInCentimos,
      currency: "PEN",
      returnUrl: new URL(`/compras/${id}`, origin).href,
      payerEmail,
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
  purchase: FoundPurchase,
  notice: Notice,
  status: PaymentStatus,
): Promise<void> {
  const next = afterPayment[purchase.status][status];
  if (next === purchase.status) return;
  const paidAt = next === "paid" ? new Date() : null;
  await db.purchase.update({
    where: { id: purchase.id },
    data: {
      status: next,
      paidAt,
      paymentMethod:
        notice.status === "paid" ? notice.payment.method : undefined,
    },
  });
  if (next === "paid") await addPurchasedCredits(db, purchase);
}

function mismatches(purchase: FoundPurchase, notice: Notice): string[] {
  if (notice.status !== "paid") return [];
  const { payment } = notice;
  const { providerReference, priceInCentimos } = purchase;
  const checks = {
    order: payment.providerReference === providerReference,
    currency: payment.currency === "PEN",
    total: payment.totalInCentimos === priceInCentimos,
    paid: payment.paidInCentimos >= priceInCentimos,
  };
  return Object.entries(checks).flatMap(([name, isRight]) =>
    isRight ? [] : [name],
  );
}

export async function applyNotice(notice: Notice): Promise<void> {
  const { noticeId: id, purchaseId, status } = notice;
  await inWriteTransaction(async (db) => {
    const purchase = await findPurchase(db, purchaseId);
    if (!purchase) {
      console.warn("A payment notice has no purchase", purchaseId);
      return;
    }
    const wrong = mismatches(purchase, notice);
    if (wrong.length > 0) {
      console.error("A payment doesn't match its purchase", id, purchaseId, {
        wrong,
      });
      return;
    }
    if (await db.paymentNotice.findUnique({ where: { id } })) return;
    const isRefund = status === "refunded" || status === "refund_failed";
    const canBeSentAgain = isRefund && !purchase.refund;
    if (!canBeSentAgain)
      await db.paymentNotice.create({ data: { id, purchaseId } });
    if (isRefund) await closeRefund(db, purchase, status);
    else await closePayment(db, purchase, notice, status);
  });
}

type Stored = Pick<
  Purchase,
  "id" | "credits" | "priceInCentimos" | "createdAt" | "paidAt"
> & {
  status: PaymentState;
  returnPath: string | null;
  providerReference: string | null;
  paymentMethod: string | null;
  refund: { status: RefundState } | null;
};

function hasLapsed({ status, createdAt }: Stored): boolean {
  const age = Date.now() - createdAt.getTime();
  return status === "pending" && age > mercadoPagoConfig.orderLifetimeMs;
}

function toPurchase(stored: Stored): Purchase {
  const {
    refund,
    status,
    returnPath,
    providerReference,
    paymentMethod,
    ...purchase
  } = stored;
  const isMercadoPago = mercadoPagoOrderId.test(providerReference ?? "");
  const payment = isMercadoPago && hasLapsed(stored) ? "failed" : status;
  return {
    ...purchase,
    returnPath: readReturnPath(returnPath),
    site: isMercadoPago ? "Mercado Pago" : undefined,
    method: readPaymentMethod(paymentMethod),
    status: refund ? `refund_${refund.status}` : payment,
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
