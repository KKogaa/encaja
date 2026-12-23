"use server";

import { randomUUID } from "node:crypto";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { fakePaymentSecret } from "@/server/payments";
import { fakeNotice, fakeProvider } from "@/server/payments/fake";
import { noticeStatuses } from "@/server/payments/provider";
import { applyNotice } from "./data";

const formSchema = z.object({
  purchaseId: z.string().min(1).max(100),
  status: z.enum(noticeStatuses),
});

export async function finishFakePaymentAction(form: FormData): Promise<void> {
  const secret = fakePaymentSecret();
  if (!secret) notFound();
  const { purchaseId, status } = formSchema.parse(Object.fromEntries(form));
  const notice = fakeNotice(secret, {
    noticeId: randomUUID(),
    purchaseId,
    status,
  });
  await applyNotice(await fakeProvider(secret).confirmNotice(notice));
  redirect(`/compras/${purchaseId}`);
}
