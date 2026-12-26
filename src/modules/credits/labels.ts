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

export const noCredits = "No tienes créditos.";

export function balanceText(balance: number): string {
  if (balance < resultPrice) return noCredits;
  return `${balance === 1 ? "Te queda" : "Te quedan"} ${creditCount(balance)}.`;
}

/** A cost and what it buys, such as "Una lista cuesta 1 crédito e incluye 3 ajustes." */
export function costText(subject: string, refinements: number): string {
  const included =
    refinements > 0 ? ` e incluye ${refinementCount(refinements)}` : "";
  return `${subject} ${creditCount(resultPrice)}${included}.`;
}

/** What opening a list for new needs will use: an included change or credits. */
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

export function priced(action: string): string {
  return `${action} (${creditCount(resultPrice)})`;
}

export const refusals: Record<Refusal, string> = {
  needs_credit: `Esto cuesta ${creditCount(resultPrice)}. Actualiza la página.`,
  no_credits: noCredits,
  daily_limit: "Tu asistente no puede gastar más créditos hoy.",
  alert_limit: "Tus alertas llegaron a su límite de este mes.",
  busy: "Tienes otro pedido en curso. Inténtalo en un momento.",
};

export const failed = "No se pudo. Inténtalo otra vez: no pagarás dos veces.";
