import Link from "next/link";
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
    <p role="status" className="rounded border border-current/30 p-4">
      {statusTitles[latest.status]}. No agregamos créditos.{" "}
      <Link href={`/compras/${latest.id}`} className="underline">
        Ver compra
      </Link>
    </p>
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
      <summary className="cursor-pointer py-2">Mis compras</summary>
      <ul className="divide-y divide-current/15">
        {purchases.map(({ id, credits, status, createdAt }) => (
          <li key={id} className="flex justify-between gap-4 py-3">
            <Link href={`/compras/${id}`} className="underline">
              {creditCount(credits)}, {formatDay(createdAt)}
            </Link>
            <span>{statusLabels[status]}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
