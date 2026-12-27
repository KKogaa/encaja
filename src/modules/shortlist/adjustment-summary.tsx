"use client";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { ErrorNotice, WaitNotice } from "@/components/notice";

import { useState, type ReactNode } from "react";
import type { ChangedNeed } from "./compare-shortlists";

export function AdjustmentSummary({
  changed,
  notes,
  dropped,
  sameOrder,
  undo,
  details,
}: {
  changed: ChangedNeed[];
  notes: string[];
  dropped: string[];
  sameOrder: boolean;
  undo: () => Promise<void>;
  details?: ReactNode;
}) {
  const [failed, setFailed] = useState(false);

  async function revert() {
    setFailed(false);
    try {
      await undo();
    } catch (cause) {
      console.warn("The adjustment cannot be undone", cause);
      setFailed(true);
    }
  }

  if (changed.length === 0)
    return (
      <WaitNotice role="status" aria-label="Qué cambió">
        {notes.map((note) => (
          <p key={note}>{note}</p>
        ))}
        <p>
          {notes.length > 0
            ? "No cambiamos nada."
            : "No entendimos qué cambiar. Prueba: «más barato» o «mínimo 70 m²»."}
        </p>
      </WaitNotice>
    );
  return (
    <Card
      as="section"
      aria-label="Qué cambió"
      role="status"
      className="space-y-2"
    >
      {notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
      <p className="font-display text-[1.0625rem] font-bold">Cambiamos</p>
      <ul>
        {changed.map(({ label, before, after }) => (
          <li key={label}>
            {label}: {before} → <strong>{after}</strong>
          </li>
        ))}
      </ul>
      {sameOrder && <p>Tus opciones quedaron en el mismo orden.</p>}
      {dropped.length > 0 && (
        <div>
          <p>Salieron de la lista:</p>
          <ul>
            {dropped.map((home, position) => (
              <li
                key={position}
                className="relative pl-3.5 before:absolute before:top-[0.6em] before:left-0.5 before:size-1.25 before:rotate-45 before:bg-current"
              >
                {home}
              </li>
            ))}
          </ul>
        </div>
      )}
      {failed && <ErrorNotice>No pudimos deshacer el cambio.</ErrorNotice>}
      {details ? (
        <div className="flex flex-wrap items-start gap-x-5 gap-y-1">
          <Button type="button" kind="quiet" size="small" onClick={revert}>
            Deshacer
          </Button>
          {details}
        </div>
      ) : (
        <Button type="button" kind="quiet" size="small" onClick={revert}>
          Deshacer
        </Button>
      )}
    </Card>
  );
}
