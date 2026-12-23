import { z } from "zod";

export type Pack = { credits: number; priceInCentimos: number };

export type Seller = {
  name: string;
  ruc: string;
  address: string;
  email: string;
};

export type PaymentState = "pending" | "paid" | "failed";

export type RefundState = "pending" | "completed" | "failed";

export type PurchaseStatus = PaymentState | `refund_${RefundState}`;

export type Purchase = Pack & {
  id: string;
  status: PurchaseStatus;
  createdAt: Date;
  paidAt: Date | null;
};

export type BuyProblem = "not_for_sale" | "price_changed" | "not_started";

export const shownPackSchema = z.object({
  credits: z.coerce.number().int().positive(),
  priceInCentimos: z.coerce.number().int().positive(),
});
