import { ButtonLink } from "@/components/button";
import { Hint } from "@/components/field";
import { Icon } from "@/components/icon";
import { WaitNotice } from "@/components/notice";
import { creditCount } from "@/modules/credits/labels";
import Link from "next/link";
import { formatDay, formatPrice, statusLabels, statusTitles } from "./labels";
import type { Purchase } from "./schema";

export function UnfinishedPurchase({
  latest,
}: {
  latest: Purchase | undefined;
}) {
  if (latest?.status !== "pending" && latest?.status !== "failed") return null;
  return (
    <WaitNotice
      role="status"
      className="flex items-center justify-between gap-3"
    >
      <span>{statusTitles[latest.status]}. No agregamos créditos.</span>
      <ButtonLink
        href={`/compras/${latest.id}`}
        kind="quiet"
        compact
        className="inline-flex w-fit"
      >
        Ver compra
      </ButtonLink>
    </WaitNotice>
  );
}

export function RefundInProcess({ purchases }: { purchases: Purchase[] }) {
  if (!purchases.some(({ status }) => status === "refund_pending")) return null;
  return (
    <p className="text-sm">
      Tu saldo no incluye los créditos de la devolución en curso.
    </p>
  );
}

export function OwnPurchases({ purchases }: { purchases: Purchase[] }) {
  return (
    <details className="group">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 font-bold [&::-webkit-details-marker]:hidden">
        Mis compras
        <span className="group-open:rotate-180">
          <Icon name="chevron-down" />
        </span>
      </summary>
      {purchases.length === 0 ? (
        <p>Aún no compraste créditos.</p>
      ) : (
        <ul className="divide-y divide-line">
          {purchases.map(
            ({ id, credits, priceInCentimos, status, createdAt }) => (
              <li
                key={id}
                className="relative flex items-center justify-between gap-x-2 py-2.5"
              >
                <div className="shrink-0">
                  {/* The link covers the row and keeps only the purchase as its name. */}
                  <Link
                    href={`/compras/${id}`}
                    className="font-bold underline-offset-4 after:absolute after:inset-0 hover:underline"
                  >
                    {creditCount(credits)}, {formatPrice(priceInCentimos)}
                  </Link>
                  <Hint>{formatDay(createdAt)}</Hint>
                </div>
                <span className="flex items-center gap-1 text-right">
                  {statusLabels[status]}
                  <span className="-rotate-90">
                    <Icon name="chevron-down" />
                  </span>
                </span>
              </li>
            ),
          )}
        </ul>
      )}
    </details>
  );
}
