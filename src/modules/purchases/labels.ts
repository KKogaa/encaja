import { currencyLabels } from "@/modules/needs/labels";
import type { PaymentMethod } from "@/server/payments/provider";
import type { BuyProblem, PurchaseStatus, ReturnPath } from "./schema";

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
  refund_pending: "Devolución en curso",
  refund_completed: "Compra devuelta",
  refund_failed: "La devolución falló",
  charged_back: "Pago revertido",
};

export const statusLabels: Record<PurchaseStatus, string> = {
  pending: "Pendiente",
  failed: "No completada",
  paid: "Pagada",
  refund_pending: "Devolución en curso",
  refund_completed: "Devuelta",
  refund_failed: "Devolución fallida",
  charged_back: "Pago revertido",
};

export const returnLabels: Record<ReturnPath, string> = {
  "/opciones": "Volver a mis opciones",
  "/comparar": "Volver a la comparación",
  "/alertas": "Volver a mis alertas",
  "/cuenta": "Volver a mi cuenta",
};

export const methodLabels: Record<PaymentMethod, string> = {
  yape: "Yape",
  card: "Tarjeta",
};

export const buyProblems: Record<BuyProblem, string> = {
  not_for_sale: "Ya no se pueden comprar créditos.",
  price_changed: "El precio cambió. Actualiza la página.",
  no_email: "Necesitas un correo verificado para comprar.",
  not_started: "No pudimos abrir el pago. Inténtalo de nuevo.",
};
