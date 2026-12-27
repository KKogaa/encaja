"use client";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Icon } from "@/components/icon";
import { formatDay } from "@/modules/purchases/labels";
import { useState, type ReactNode } from "react";
import { changeAmount, changeReason } from "./labels";
import type { BalanceChange } from "./schema";

const latest = 4;

// Stable across renders, so React focuses the row once.
const focus = (row: HTMLElement | null) => row?.focus();

export function BalanceHistory({
  changes,
  children,
}: {
  changes: BalanceChange[];
  children?: ReactNode;
}) {
  const [all, setAll] = useState(false);
  const [focusId, setFocusId] = useState<string>();
  const shown = all ? changes : changes.slice(0, latest);
  return (
    <Card as="section" className="space-y-3">
      {changes.length > 0 && (
        <>
          <h2>Movimientos</h2>
          <ul className="divide-y divide-line">
            {shown.map((change) => (
              <li
                key={change.id}
                // Focus moves to the first row that "Ver todo" adds, as the button leaves.
                ref={change.id === focusId ? focus : undefined}
                tabIndex={change.id === focusId ? -1 : undefined}
                className="flex items-baseline justify-between gap-4 py-2.5"
              >
                <span>
                  {changeReason(change)}{" "}
                  <span className="text-sm whitespace-nowrap text-muted">
                    · {formatDay(change.createdAt)}
                  </span>
                </span>
                <span className="font-bold whitespace-nowrap">
                  {changeAmount(change.amount)}
                </span>
              </li>
            ))}
          </ul>
          {shown.length < changes.length && (
            <Button
              kind="quiet"
              type="button"
              onClick={() => {
                setAll(true);
                setFocusId(changes[latest]?.id);
              }}
            >
              Ver todo
              <Icon name="chevron-down" />
            </Button>
          )}
        </>
      )}
      {children}
    </Card>
  );
}
