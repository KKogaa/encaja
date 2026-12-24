import { summaryClass } from "@/components/link";
import { formatDay } from "@/modules/purchases/labels";
import { changeAmount, changeReasons } from "./labels";
import type { BalanceChange } from "./schema";

export function BalanceHistory({ changes }: { changes: BalanceChange[] }) {
  if (changes.length === 0) return null;
  return (
    <details>
      <summary className={summaryClass}>Historial de créditos</summary>
      <ul className="divide-y divide-line">
        {changes.map(({ id, reason, amount, createdAt }) => (
          <li key={id} className="flex justify-between gap-4 py-3">
            <span>
              {changeReasons[reason]}, {formatDay(createdAt)}
            </span>
            <span className="font-semibold">{changeAmount(amount)}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
