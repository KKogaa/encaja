import { z } from "zod";
import type { PaymentMethod, PaymentSite } from "@/server/payments/provider";

const returnPathSchema = z.enum([
  "/opciones",
  "/comparar",
  "/alertas",
  "/cuenta",
]);

export type ReturnPath = z.infer<typeof returnPathSchema>;

export function readReturnPath(value: unknown): ReturnPath | undefined {
  return returnPathSchema.safeParse(value).data;
}

export function creditsPath(from?: ReturnPath): string {
  return from ? `/creditos?volver=${from}` : "/creditos";
}

const paymentMethodSchema = z.enum(["yape", "card"]);

export function readPaymentMethod(value: unknown): PaymentMethod | undefined {
  return paymentMethodSchema.safeParse(value).data;
}

export type Pack = { credits: number; priceInCentimos: number };

export type Packs = [smallest: Pack, ...larger: Pack[]];

export function packCode({ credits, priceInCentimos }: Pack): string {
  return `${credits}:${priceInCentimos}`;
}

export type Seller = {
  name: string;
  ruc: string;
  address: string;
  email: string;
};

export type PaymentState = "pending" | "paid" | "failed";

export type RefundState = "pending" | "completed" | "failed";

export type ChargebackState = "charged_back" | "reimbursed";

export type PurchaseStatus =
  PaymentState | `refund_${RefundState}` | "charged_back";

export type Purchase = Pack & {
  id: string;
  status: PurchaseStatus;
  createdAt: Date;
  paidAt: Date | null;
  returnPath?: ReturnPath;
  site?: PaymentSite;
  method?: PaymentMethod;
};

export type BuyProblem =
  "not_for_sale" | "price_changed" | "no_email" | "not_started";
