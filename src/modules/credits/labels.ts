import {
  resultPrice,
  type BalanceChange,
  type Credits,
  type Refusal,
} from "./schema";

export function creditCount(amount: number): string {
  return amount === 1 ? "1 crédito" : `${amount} créditos`;
}

export function refinementCount(amount: number): string {
  return amount === 1 ? "1 ajuste" : `${amount} ajustes`;
}

export function listCount(amount: number): string {
  return amount === 1 ? "1 lista" : `${amount} listas`;
}

export const noCredits = "No tienes créditos.";

export function balanceText(balance: number): string {
  if (balance < resultPrice) return noCredits;
  return `${balance === 1 ? "Te queda" : "Te quedan"} ${creditCount(balance)}.`;
}

export function includedChange(left: number): string {
  return left === 1 ? "tu último ajuste" : `1 de tus ${refinementCount(left)}`;
}

export function costText(subject: string, refinements: number): string {
  const included =
    refinements > 0 ? ` e incluye ${refinementCount(refinements)}` : "";
  return `${subject} ${creditCount(resultPrice)}${included}.`;
}

export function nextListCost({
  balance,
  refinementsPerCredit,
}: Pick<Credits, "balance" | "refinementsPerCredit">): string {
  if (balance < resultPrice)
    return `No tienes créditos para ver otra lista. ${costText("Cuesta", refinementsPerCredit)}`;
  return `${costText("La lista nueva cuesta", refinementsPerCredit)} ${balanceText(balance)}`;
}

export function changeAmount(amount: number): string {
  return amount.toLocaleString("es-PE", { signDisplay: "always" });
}

export const changeReasons: Record<BalanceChange["reason"], string> = {
  starting: "Créditos iniciales",
  shortlist: "Búsqueda",
  comparison: "Comparación",
  alert: "Alerta",
  purchase: "Compra",
  refund: "Devolución",
};

export function changeReason({
  reason,
  byAssistant,
}: Pick<BalanceChange, "reason" | "byAssistant">): string {
  return byAssistant && reason === "shortlist"
    ? "Búsqueda de tu asistente"
    : changeReasons[reason];
}

export function priced(action: string): string {
  return `${action} (${creditCount(resultPrice)})`;
}

export function creditPays({
  refinements,
  alerts,
  assistantLists,
}: {
  refinements: number;
  alerts: boolean;
  assistantLists?: number;
}): string {
  const shortlist =
    refinements > 0
      ? `una lista de opciones con ${refinementCount(refinements)}`
      : "una lista de opciones";
  const items = alerts
    ? [shortlist, "una comparación", "un envío de alertas"]
    : [shortlist, "una comparación"];
  const last = items.pop();
  const subject =
    resultPrice === 1 ? "Un crédito paga" : `${creditCount(resultPrice)} pagan`;
  const base = `${subject} ${items.join(", ")} o ${last}. Si nada encaja, no pagas.`;
  return assistantLists === undefined
    ? base
    : `${base} Con tu asistente de IA, ${creditCount(resultPrice)} ${resultPrice === 1 ? "paga" : "pagan"} ${listCount(assistantLists)}.`;
}

export const refusals: Record<Refusal, string> = {
  needs_credit: `Esto cuesta ${creditCount(resultPrice)}. Actualiza la página.`,
  no_credits: noCredits,
  daily_limit: "Tu asistente no puede gastar más créditos hoy.",
  alert_limit: "Tus alertas llegaron a su límite de este mes.",
  busy: "Tienes otro pedido en curso. Inténtalo en un momento.",
};

export const failed = "No se pudo. Inténtalo otra vez: no pagarás dos veces.";
