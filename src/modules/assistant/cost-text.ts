import { creditCount, refinementCount } from "@/modules/credits/labels";
import { resultPrice } from "@/modules/credits/schema";

export function listCost(
  article: "Una" | "La",
  includedChanges: number,
): string {
  const includes = includedChanges
    ? ` e incluye ${refinementCount(includedChanges)}`
    : "";
  return `${article} lista nueva cuesta ${creditCount(resultPrice)}${includes}.`;
}

const paidIsFree = "Ver lo ya pagado es gratis.";

const cannotSpend =
  "No puede gastar créditos. Puede ver lo ya pagado y usar tus ajustes gratis.";

export function dailySpendingText(
  includedChanges: number,
  dailyLimit: number,
): string {
  if (dailyLimit < resultPrice) return cannotSpend;
  return `${listCost("Una", includedChanges)} ${paidIsFree}`;
}

export function beforeConnectingText(
  includedChanges: number,
  dailyLimit: number,
): string {
  const terms = dailySpendingText(includedChanges, dailyLimit);
  if (dailyLimit < resultPrice)
    return `${listCost("Una", includedChanges)} ${terms}`;
  return `${terms} Podrá gastar hasta ${creditCount(dailyLimit)} al día.`;
}
