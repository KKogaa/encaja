import { creditCount, listCount } from "@/modules/credits/labels";
import { resultPrice } from "@/modules/credits/schema";

export function listCost(
  article: "Una" | "La",
  listsPerCredit: number,
): string {
  return `${article} lista nueva cuesta ${creditCount(resultPrice)}, que paga ${listCount(listsPerCredit)}.`;
}

const paidIsFree = "Ver lo ya pagado es gratis.";

const cannotSpend =
  "No puede gastar créditos. Puede ver lo ya pagado y usar las listas que le queden.";

export function dailySpendingText(
  listsPerCredit: number,
  dailyLimit: number,
): string {
  if (dailyLimit < resultPrice) return cannotSpend;
  return `${listCost("Una", listsPerCredit)} ${paidIsFree}`;
}

export function beforeConnectingText(
  listsPerCredit: number,
  dailyLimit: number,
): string {
  const terms = dailySpendingText(listsPerCredit, dailyLimit);
  if (dailyLimit < resultPrice)
    return `${listCost("Una", listsPerCredit)} ${terms}`;
  return `${terms} Podrá gastar hasta ${creditCount(dailyLimit)} al día.`;
}
