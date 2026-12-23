export const resultPrice = 1;

export type ResultKind = "shortlist" | "comparison";

export type Refusal = "needs_credit" | "no_credits" | "busy";

export type Credits = {
  balance: number;
  onSale: boolean;
  freeRefinements: number;
  refinementsPerCredit: number;
  paid: string[];
};
