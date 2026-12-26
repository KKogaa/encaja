"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser, verifiedEmail } from "@/server/auth";
import { paymentProvider } from "@/server/payments";
import { packsOnSale } from "./config";
import { findOwnPurchase, startPurchase } from "./data";
import {
  packCode,
  readReturnPath,
  type BuyProblem,
  type PurchaseStatus,
} from "./schema";

export async function buyPackAction(
  _previous: BuyProblem | undefined,
  form: FormData,
): Promise<BuyProblem> {
  const user = await requireUser();
  const shown = z.string().parse(form.get("pack"));
  const packs = packsOnSale();
  const provider = paymentProvider();
  if (!packs || !provider) return "not_for_sale";
  const pack = packs.find((onSale) => packCode(onSale) === shown);
  if (!pack) return "price_changed";
  const payerEmail = provider.needsPayerEmail
    ? await verifiedEmail(user.id)
    : undefined;
  if (provider.needsPayerEmail && !payerEmail) return "no_email";
  const origin = z.url().parse((await headers()).get("origin"));
  const checkoutUrl = await startPurchase(user.id, pack, provider, origin, {
    payerEmail,
    returnPath: readReturnPath(form.get("volver")),
  });
  if (!checkoutUrl) return "not_started";
  redirect(checkoutUrl);
}

export async function purchaseStatusAction(
  id: string,
): Promise<PurchaseStatus | undefined> {
  const user = await requireUser();
  const purchase = await findOwnPurchase(user.id, z.string().parse(id));
  return purchase?.status;
}
