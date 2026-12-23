import "server-only";
import { creditCount } from "@/modules/credits/labels";
import { paymentProvider } from "@/server/payments";
import { formatDay, formatPrice, statusLabels } from "./labels";
import { approveRefund, listOpenRefunds, type RefundOutcome } from "./refunds";

type Report = { ok: boolean; lines: string[] };

const usage = [
  "Uso:",
  "  pnpm refunds list",
  "  pnpm refunds approve <número de compra>",
];

const outcomes: Record<RefundOutcome, string> = {
  requested: "Devolución pedida. Se completa cuando el proveedor la confirme.",
  unconfirmed:
    "No sabemos si el proveedor recibió el pedido. Apruébala de nuevo.",
  failed: "El proveedor no aceptó la devolución. Quedó como caso por revisar.",
  not_found: "No hay una compra con ese número.",
  not_paid: "Esa compra no está pagada.",
  already_refunded: "Esa compra ya fue devuelta.",
  spent: "No se puede devolver: la cuenta no tiene tantos créditos libres.",
};

async function list(): Promise<Report> {
  const refunds = await listOpenRefunds();
  if (refunds.length === 0)
    return { ok: true, lines: ["No hay devoluciones por revisar."] };
  return {
    ok: true,
    lines: refunds.map(({ purchaseId, status, updatedAt, purchase }) =>
      [
        purchaseId,
        statusLabels[`refund_${status}`],
        creditCount(purchase.credits),
        formatPrice(purchase.priceInCentimos),
        formatDay(updatedAt),
      ].join(" · "),
    ),
  };
}

async function approve(purchaseId: string): Promise<Report> {
  const provider = paymentProvider();
  if (!provider)
    return { ok: false, lines: ["No hay un proveedor de pagos configurado."] };
  const outcome = await approveRefund(purchaseId, provider);
  return { ok: outcome === "requested", lines: [outcomes[outcome]] };
}

export async function runRefundsCommand(args: string[]): Promise<Report> {
  const [name, purchaseId] = args;
  if (name === "list") return list();
  if (name === "approve" && purchaseId) return approve(purchaseId);
  return { ok: false, lines: usage };
}
