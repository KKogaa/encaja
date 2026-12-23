import "server-only";
import { z } from "zod";
import { paymentProvider } from "@/server/payments";
import type { Pack, Seller } from "./schema";

const text = z.string().trim().min(1);

const packEnvironment = z.object({
  CREDITS_PACK_SIZE: z
    .string()
    .regex(/^[1-9]\d{0,3}$/)
    .transform(Number),
  CREDITS_PACK_PRICE_CENTIMOS: z
    .string()
    .regex(/^[1-9]\d{0,6}$/)
    .transform(Number),
});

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

export function packOnSale(): Pack | undefined {
  if (!paymentProvider() || !seller()) return undefined;
  const { data } = packEnvironment.safeParse(process.env);
  return (
    data && {
      credits: data.CREDITS_PACK_SIZE,
      priceInCentimos: data.CREDITS_PACK_PRICE_CENTIMOS,
    }
  );
}
