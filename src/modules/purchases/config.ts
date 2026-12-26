import "server-only";
import { z } from "zod";
import { paymentProvider } from "@/server/payments";
import type { PaymentSite } from "@/server/payments/provider";
import type { Packs, Seller } from "./schema";

const text = z.string().trim().min(1);

const packSchema = z
  .string()
  .transform((code) => code.split(":"))
  .pipe(
    z.tuple([
      z.string().regex(/^[1-9]\d{0,3}$/),
      z.string().regex(/^[1-9]\d{0,6}$/),
    ]),
  )
  .transform(([credits, priceInCentimos]) => ({
    credits: Number(credits),
    priceInCentimos: Number(priceInCentimos),
  }));

const packsSchema = z
  .string()
  .transform((list) => list.split(","))
  .pipe(z.array(packSchema).max(4))
  .refine(
    (packs) =>
      new Set(packs.map(({ credits }) => credits)).size === packs.length,
  );

const sellerEnvironment = z.object({
  SELLER_NAME: text,
  SELLER_RUC: z.string().regex(/^\d{11}$/),
  SELLER_ADDRESS: text,
  SELLER_EMAIL: z.email(),
});

export function seller(): Seller | undefined {
  const { data } = sellerEnvironment.safeParse(process.env);
  return (
    data && {
      name: data.SELLER_NAME,
      ruc: data.SELLER_RUC,
      address: data.SELLER_ADDRESS,
      email: data.SELLER_EMAIL,
    }
  );
}

export function paymentSite(): PaymentSite | undefined {
  return paymentProvider()?.site;
}

export function packsOnSale(): Packs | undefined {
  if (!paymentProvider() || !seller()) return undefined;
  const { data = [] } = packsSchema.safeParse(process.env.CREDITS_PACKS);
  const [smallest, ...larger] = data.toSorted((a, b) => a.credits - b.credits);
  if (smallest) return [smallest, ...larger];
  console.warn("Nothing is on sale: CREDITS_PACKS is missing or invalid");
  return undefined;
}

export function lowestPrice(): number | undefined {
  const packs = packsOnSale();
  return packs && Math.min(...packs.map((pack) => pack.priceInCentimos));
}
