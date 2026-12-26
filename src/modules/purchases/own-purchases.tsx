import { Card } from "@/components/card";
import { Hint } from "@/components/field";
import { TextLink, summaryClass } from "@/components/link";
import { WaitNotice } from "@/components/notice";
import { creditCount } from "@/modules/credits/labels";
import { formatDay, formatPrice, statusLabels, statusTitles } from "./labels";
import type { Purchase } from "./schema";

export function UnfinishedPurchase({
  latest,
}: {
  latest: Purchase | undefined;
}) {
  if (latest?.status !== "pending" && latest?.status !== "failed") return null;
  return (
    <WaitNotice role="status">
      {statusTitles[latest.status]}. No agregamos créditos.{" "}
      <TextLink href={`/compras/${latest.id}`}>Ver compra</TextLink>
    </WaitNotice>
  );
}

export function RefundInProcess({ purchases }: { purchases: Purchase[] }) {
  if (!purchases.some(({ status }) => status === "refund_pending")) return null;
  return <p>Tu saldo no incluye los créditos de la devolución en curso.</p>;
}

export function OwnPurchases({ purchases }: { purchases: Purchase[] }) {
  return (
    <details>
      <summary className={summaryClass}>Mis compras</summary>
      {purchases.length === 0 ? (
        <p>Aún no compraste créditos.</p>
      ) : (
        <Card className="py-1 md:py-1">
          <ul className="divide-y divide-line">
            {purchases.map(
              ({ id, credits, priceInCentimos, status, createdAt }) => (
                <li
                  key={id}
                  className="flex items-baseline justify-between gap-x-4 py-1"
                >
                  <div className="pb-2">
                    <TextLink href={`/compras/${id}`} layout="standalone">
                      {creditCount(credits)}, {formatPrice(priceInCentimos)}
                    </TextLink>
                    <Hint>{formatDay(createdAt)}</Hint>
                  </div>
                  <span className="text-right">{statusLabels[status]}</span>
                </li>
              ),
            )}
          </ul>
        </Card>
      )}
    </details>
  );
}
