import { ButtonAnchor } from "@/components/button";
import { Card } from "@/components/card";
import { TextLink } from "@/components/link";
import { ErrorNotice, WaitNotice } from "@/components/notice";
import { PageTitle } from "@/components/page";
import type { ReactNode } from "react";
import { ListingFacts } from "@/modules/listings/listing-facts";
import { NextStep } from "@/modules/shortlist/needs-gate";
import { formatDay, formatPrice, statusTitles } from "./labels";
import type { Purchase, PurchaseStatus } from "./schema";

const outcomes: Record<PurchaseStatus, (id: string) => ReactNode> = {
  pending: (id) => (
    <>
      <WaitNotice role="status">
        Aún no agregamos créditos. Si ya pagaste, espera unos minutos.
      </WaitNotice>
      <ButtonAnchor href={`/compras/${id}`}>Actualizar</ButtonAnchor>
      <p>
        ¿No pagaste? <TextLink href="/creditos">Compra de nuevo</TextLink>
      </p>
    </>
  ),
  failed: () => (
    <>
      <ErrorNotice>No agregamos créditos.</ErrorNotice>
      <NextStep href="/creditos" label="Intentar de nuevo" />
    </>
  ),
  paid: () => <NextStep href="/opciones" label="Ver mis opciones" />,
  refund_pending: () => (
    <WaitNotice role="status">
      Mientras tanto, no puedes usar los créditos de esta compra.
    </WaitNotice>
  ),
  refund_completed: () => (
    <p>Devolvimos tu pago y retiramos los créditos de esta compra.</p>
  ),
  refund_failed: () => (
    <ErrorNotice>
      Tus créditos no cambiaron. Estamos revisando el caso.
    </ErrorNotice>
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
      <PageTitle>{statusTitles[status]}</PageTitle>
      {outcomes[status](id)}
      <Card className="[&_dd]:wrap-anywhere [&_dt]:shrink-0">
        <ListingFacts
          rows={rows.map(([label, value]) => ({
            label,
            value,
            missing: false,
          }))}
          note={
            paidAt
              ? "Constancia de compra. No es boleta ni factura."
              : undefined
          }
        />
      </Card>
    </>
  );
}
