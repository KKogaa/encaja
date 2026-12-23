import { currencyLabels } from "@/modules/needs/labels";
import type { BuyProblem, PurchaseStatus } from "./schema";

export function formatPrice(centimos: number): string {
  const amount = (centimos / 100).toLocaleString("es-PE", {
    minimumFractionDigits: 2,
  });
  return `${currencyLabels.PEN} ${amount}`;
}

export function formatDay(date: Date): string {
  return date.toLocaleDateString("es-PE", {
    dateStyle: "medium",
    timeZone: "America/Lima",
  });
}

export const statusTitles: Record<PurchaseStatus, string> = {
  pending: "Pago pendiente",
  failed: "El pago no se completó",
  paid: "Compra completada",
};

export const statusLabels: Record<PurchaseStatus, string> = {
  pending: "Pendiente",
  failed: "No completada",
  paid: "Pagada",
};

export const buyProblems: Record<BuyProblem, string> = {
  not_for_sale: "Ya no se pueden comprar créditos.",
  price_changed: "El precio cambió. Actualiza la página.",
  not_started: "No pudimos abrir el pago. Inténtalo de nuevo.",
};
