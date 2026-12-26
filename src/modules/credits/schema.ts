import { z } from "zod";

export const resultPrice = 1;

export type ResultKind =
  "shortlist" | "assistant_shortlist" | "comparison" | "alert";

export const changeReasonSchema = z.enum([
  "starting",
  "shortlist",
  "comparison",
  "alert",
  "purchase",
  "refund",
]);

export type BalanceChange = {
  id: string;
  reason: z.infer<typeof changeReasonSchema>;
  amount: number;
  byAssistant: boolean;
  createdAt: Date;
};

export type Refusal =
  "needs_credit" | "no_credits" | "daily_limit" | "alert_limit" | "busy";

export type Credits = {
  balance: number;
  priceFrom?: number;
  freeRefinements: number;
  refinementsPerCredit: number;
  paid: string[];
};
