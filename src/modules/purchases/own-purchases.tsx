import { Card } from "@/components/card";
import { TextLink, summaryClass } from "@/components/link";
import { WaitNotice } from "@/components/notice";
import { creditCount } from "@/modules/credits/labels";
import { formatDay, statusLabels, statusTitles } from "./labels";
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
  if (purchases.length === 0) return null;
  return (
    <details>
      <summary className={summaryClass}>Mis compras</summary>
      <Card className="py-1 md:py-1">
        <ul className="divide-y divide-line">
          {purchases.map(({ id, credits, status, createdAt }) => (
            <li
              key={id}
              className="flex flex-wrap items-center justify-between gap-x-4 py-1"
            >
              <TextLink href={`/compras/${id}`} layout="standalone">
                {creditCount(credits)}, {formatDay(createdAt)}
              </TextLink>
              <span className="ml-auto">{statusLabels[status]}</span>
            </li>
          ))}
        </ul>
      </Card>
    </details>
  );
}
