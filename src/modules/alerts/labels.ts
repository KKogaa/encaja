import { balanceText, creditCount } from "@/modules/credits/labels";
import { resultPrice } from "@/modules/credits/schema";
import { formatDay } from "@/modules/purchases/labels";
import type { LatestDigest } from "./data";
import type { AlertOutcome, OwnAlerts } from "./schema";

export const outcomeLabels: Record<AlertOutcome, string> = {
  sent: "Alertas enviadas",
  already_sent: "Ya enviadas por otra revisión",
  no_match: "Sin avisos nuevos",
  no_credits: "Sin créditos",
  alert_limit: "En su límite del mes",
  busy: "Con otro pedido en curso",
  failed: "Con errores",
};

export const outcomes = Object.keys(outcomeLabels) as AlertOutcome[];

export const alertCost = `Cada alerta aparece aquí y cuesta ${creditCount(resultPrice)}, sin importar cuántos avisos traiga. Si nada nuevo cumple lo obligatorio, no pagas.`;

export function alertSpending({
  limit,
  pause,
  balance,
  spent,
}: Omit<OwnAlerts, "digests" | "salesUnavailable">): string {
  if (!limit) return balanceText(balance);
  const month =
    spent > limit
      ? `Este mes gastaron ${creditCount(spent)}.`
      : `Este mes: ${spent} de ${creditCount(limit)}.`;
  return pause === "no_credits" ? month : `${month} ${balanceText(balance)}`;
}

export const buyingAlerts =
  "Buscas comprar: te avisaremos solo de avisos en venta.";

export const salesNotLoaded =
  "No pudimos cargar los avisos en venta. Vuelve a intentarlo en unos minutos. No se cobró nada.";

export function newHomes(count: number): string {
  return count === 1 ? "1 aviso nuevo" : `${count} avisos nuevos`;
}

export function hiddenHomes(count: number): string {
  return count === 1
    ? "1 aviso ya no está disponible o ya no cumple."
    : `${count} avisos ya no están disponibles o ya no cumplen.`;
}

export function alertsLinkText(latest: LatestDigest | undefined): string {
  return latest
    ? `Última alerta: ${newHomes(latest.homes)}, ${formatDay(latest.createdAt)}`
    : "Alertas de avisos nuevos";
}
