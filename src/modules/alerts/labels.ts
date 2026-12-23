import { formatDay } from "@/modules/purchases/labels";
import type { LatestDigest } from "./data";
import type { AlertOutcome } from "./schema";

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
