import { creditCount, listCount } from "@/modules/credits/labels";
import { resultPrice } from "@/modules/credits/schema";

export function listCost(
  article: "Una" | "La",
  listsPerCredit: number,
): string {
  const price = creditCount(resultPrice);
  if (listsPerCredit === 1) return `${article} lista nueva cuesta ${price}.`;
  return `${price} ${resultPrice === 1 ? "paga" : "pagan"} ${listCount(listsPerCredit)} nuevas.`;
}

const paidIsFree = "Ver lo ya pagado es gratis.";

const cannotSpendOne =
  "No puede gastar créditos. Puede ver lo ya pagado y usar las listas que le queden.";

const cannotSpendMany =
  "No pueden gastar créditos. Pueden ver lo ya pagado y usar las listas que queden.";

export function dailySpendingText(
  listsPerCredit: number,
  dailyLimit: number,
  multiple = false,
): string {
  if (dailyLimit < resultPrice)
    return multiple ? cannotSpendMany : cannotSpendOne;
  return `${listCost("Una", listsPerCredit)} ${paidIsFree}`;
}
