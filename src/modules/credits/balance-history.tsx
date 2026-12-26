import { Card } from "@/components/card";
import { summaryClass } from "@/components/link";
import { formatDay } from "@/modules/purchases/labels";
import { changeAmount, changeReason } from "./labels";
import type { BalanceChange } from "./schema";

export function BalanceHistory({ changes }: { changes: BalanceChange[] }) {
  if (changes.length === 0) return null;
  return (
    <details>
      <summary className={summaryClass}>Historial de créditos</summary>
      <Card>
        <ul className="divide-y divide-line">
          {changes.map((change) => (
            <li
              key={change.id}
              className="flex justify-between gap-4 py-3 first:pt-0 last:pb-0"
            >
              <span>
                {changeReason(change)}, {formatDay(change.createdAt)}
              </span>
              <span className="font-semibold whitespace-nowrap">
                {changeAmount(change.amount)}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </details>
  );
}
