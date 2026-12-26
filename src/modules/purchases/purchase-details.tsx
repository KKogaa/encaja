import { ButtonAnchor } from "@/components/button";
import { Card } from "@/components/card";
import { TextLink } from "@/components/link";
import { ErrorNotice, WaitNotice } from "@/components/notice";
import type { ReactNode } from "react";
import { creditCount } from "@/modules/credits/labels";
import type { FactRow } from "@/modules/listings/fact-rows";
import { ListingFacts } from "@/modules/listings/listing-facts";
import { NextStep } from "@/modules/shortlist/needs-gate";
import { formatDay, formatPrice, methodLabels, returnLabels } from "./labels";
import {
  PendingUpdates,
  PurchaseTitle,
  type ReadStatus,
} from "./purchase-updates";
import {
  creditsPath,
  type Purchase,
  type PurchaseStatus,
  type Seller,
} from "./schema";

type Shown = {
  purchase: Purchase;
  balance: number;
  readStatus: ReadStatus;
};

type Outcome = {
  sentence: (shown: Shown) => ReactNode;
  next?: (shown: Shown) => ReactNode;
};

const outcomes: Record<PurchaseStatus, Outcome> = {
  pending: {
    sentence: () => (
      <WaitNotice>
        Aún no agregamos créditos. Si ya pagaste, no pagues otra vez: llegan
        solos.
      </WaitNotice>
    ),
    next: ({ purchase: { id }, readStatus }) => (
      <>
        <PendingUpdates id={id} readStatus={readStatus} />
        <ButtonAnchor href={`/compras/${id}`} kind="secondary">
          Actualizar ahora
        </ButtonAnchor>
      </>
    ),
  },
  failed: {
    sentence: () => <ErrorNotice>No agregamos créditos.</ErrorNotice>,
    next: ({ purchase: { returnPath } }) => (
      <>
        <p>
          Si tu banco o Yape muestra un cobro, escríbenos con el número de
          compra.
        </p>
        <NextStep href={creditsPath(returnPath)} label="Intentar de nuevo" />
      </>
    ),
  },
  paid: {
    sentence: ({ purchase: { credits }, balance }) => (
      <p>
        Agregamos {creditCount(credits)}. Ahora tienes {balance}.
      </p>
    ),
    next: ({ purchase: { returnPath } }) => (
      <NextStep
        href={returnPath ?? "/opciones"}
        label={returnPath ? returnLabels[returnPath] : "Ver mis opciones"}
      />
    ),
  },
  refund_pending: {
    sentence: () => (
      <WaitNotice>
        Mientras tanto, no puedes usar los créditos de esta compra.
      </WaitNotice>
    ),
  },
  refund_completed: {
    sentence: () => (
      <p>Devolvimos tu pago y retiramos los créditos de esta compra.</p>
    ),
  },
  refund_failed: {
    sentence: () => (
      <ErrorNotice>
        Tus créditos no cambiaron. Estamos revisando el caso.
      </ErrorNotice>
    ),
  },
  charged_back: {
    sentence: () => <p>Retiramos los créditos que quedaban de esta compra.</p>,
  },
};

function mailDraft(address: string, subject: string): string {
  return `mailto:${address}?subject=${encodeURIComponent(subject)}`;
}

function factRows(purchase: Purchase, seller: Seller | undefined): FactRow[] {
  const { id, credits, priceInCentimos, createdAt, paidAt, site, method } =
    purchase;
  const rows = [
    { label: "Créditos", value: String(credits) },
    { label: "Total, con IGV", value: formatPrice(priceInCentimos) },
    { label: "Fecha", value: formatDay(paidAt ?? createdAt) },
    ...(paidAt && site ? [{ label: "Pagado en", value: site }] : []),
    ...(paidAt && method
      ? [{ label: "Medio de pago", value: methodLabels[method] }]
      : []),
    ...(paidAt && seller
      ? [
          {
            label: "Vende",
            value: seller.name,
            detail: `RUC\u00a0${seller.ruc}`,
          },
        ]
      : []),
    { label: "Número", value: id },
  ];
  return rows.map((row) => ({ ...row, missing: false }));
}

export function PurchaseDetails({
  seller,
  refundable,
  ...shown
}: Shown & { seller: Seller | undefined; refundable: boolean }) {
  const { purchase } = shown;
  const { id, status, paidAt, returnPath } = purchase;
  const { sentence, next } = outcomes[status];
  const isPending = status === "pending";
  return (
    <>
      <PurchaseTitle status={status} />
      <div className="max-w-130 space-y-6">
        <div aria-live="polite">{sentence(shown)}</div>
        {next?.(shown)}
        <Card className="[&_dd]:wrap-anywhere [&_dt]:shrink-0">
          <ListingFacts
            rows={factRows(purchase, seller)}
            note={
              paidAt
                ? "Constancia de compra. No es boleta ni factura."
                : undefined
            }
          />
        </Card>
        <div
          className={`flex gap-x-5 ${isPending ? "flex-col items-start" : "flex-wrap"}`}
        >
          {isPending && (
            <TextLink href={creditsPath(returnPath)} layout="standalone">
              No pagué: comprar de nuevo
            </TextLink>
          )}
          {seller && (
            <TextLink
              href={mailDraft(seller.email, `Compra ${id}`)}
              layout="standalone"
            >
              Escribir sobre esta compra
            </TextLink>
          )}
          {seller && refundable && (
            <TextLink
              href={mailDraft(seller.email, `Devolución de la compra ${id}`)}
              layout="standalone"
            >
              Pedir devolución
            </TextLink>
          )}
        </div>
      </div>
    </>
  );
}
