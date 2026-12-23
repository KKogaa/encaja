import Link from "next/link";
import type { ReactNode } from "react";
import { ListingFacts } from "@/modules/listings/listing-facts";
import { NextStep } from "@/modules/shortlist/needs-gate";
import { formatDay, formatPrice, statusTitles } from "./labels";
import type { Purchase, PurchaseStatus } from "./schema";

const outcomes: Record<PurchaseStatus, (id: string) => ReactNode> = {
  pending: (id) => (
    <>
      <p>Aún no agregamos créditos. Si ya pagaste, espera unos minutos.</p>
      <a
        href={`/compras/${id}`}
        className="bg-foreground text-background block rounded px-4 py-3 text-center font-semibold"
      >
        Actualizar
      </a>
      <p>
        ¿No pagaste?{" "}
        <Link href="/creditos" className="underline">
          Compra de nuevo
        </Link>
      </p>
    </>
  ),
  failed: () => (
    <>
      <p>No agregamos créditos.</p>
      <NextStep href="/creditos" label="Intentar de nuevo" />
    </>
  ),
  paid: () => <NextStep href="/opciones" label="Ver mis opciones" />,
  refund_pending: () => (
    <p>Mientras tanto, no puedes usar los créditos de esta compra.</p>
  ),
  refund_completed: () => (
    <p>Devolvimos tu pago y retiramos los créditos de esta compra.</p>
  ),
  refund_failed: () => (
    <p>Tus créditos no cambiaron. Estamos revisando el caso.</p>
  ),
};

export function PurchaseDetails({ purchase }: { purchase: Purchase }) {
  const { id, status, credits, priceInCentimos, createdAt, paidAt } = purchase;
  const rows = [
    ["Créditos", String(credits)],
    ["Total, con IGV", formatPrice(priceInCentimos)],
    ["Fecha", formatDay(paidAt ?? createdAt)],
    ["Número", id],
  ] as const;
  return (
    <>
      <h1 className="text-3xl font-semibold">{statusTitles[status]}</h1>
      {outcomes[status](id)}
      <ListingFacts
        rows={rows.map(([label, value]) => ({ label, value, missing: false }))}
        note={
          paidAt ? "Constancia de compra. No es boleta ni factura." : undefined
        }
      />
    </>
  );
}
