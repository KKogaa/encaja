"use server";

import { randomUUID } from "node:crypto";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/server/db";
import { fakePaymentSecret } from "@/server/payments";
import { fakeNotice, fakeProvider } from "@/server/payments/fake";
import { noticeStatuses, type Payment } from "@/server/payments/provider";
import { applyNotice } from "./data";
import { findPurchase } from "./find-purchase";

const formSchema = z.object({
  purchaseId: z.string().min(1).max(100),
  status: z.enum(noticeStatuses),
});

async function fullPayment(purchaseId: string): Promise<Payment> {
  const purchase = await findPurchase(getDb(), purchaseId);
  if (!purchase?.providerReference) notFound();
  return {
    providerReference: purchase.providerReference,
    totalInCentimos: purchase.priceInCentimos,
    paidInCentimos: purchase.priceInCentimos,
    currency: "PEN",
  };
}

export async function finishFakePaymentAction(form: FormData): Promise<void> {
  const secret = fakePaymentSecret();
  if (!secret) notFound();
  const { purchaseId, status } = formSchema.parse(Object.fromEntries(form));
  const base = { noticeId: randomUUID(), purchaseId };
  const request = fakeNotice(
    secret,
    status === "paid"
      ? { ...base, status, payment: await fullPayment(purchaseId) }
      : { ...base, status },
  );
  const notice = await fakeProvider(secret).confirmNotice(request);
  if (notice) await applyNotice(notice);
  redirect(`/compras/${purchaseId}`);
}
