"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/server/auth";
import { paymentProvider } from "@/server/payments";
import { packOnSale } from "./config";
import { startPurchase } from "./data";
import { shownPackSchema, type BuyProblem } from "./schema";

export async function buyPackAction(
  _previous: BuyProblem | undefined,
  form: FormData,
): Promise<BuyProblem> {
  const user = await requireUser();
  const shown = shownPackSchema.parse(Object.fromEntries(form));
  const pack = packOnSale();
  const provider = paymentProvider();
  if (!pack || !provider) return "not_for_sale";
  if (
    shown.credits !== pack.credits ||
    shown.priceInCentimos !== pack.priceInCentimos
  )
    return "price_changed";
  const origin = z.url().parse((await headers()).get("origin"));
  const checkoutUrl = await startPurchase(user.id, pack, provider, origin);
  if (!checkoutUrl) return "not_started";
  redirect(checkoutUrl);
}
