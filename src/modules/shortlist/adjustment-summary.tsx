"use client";

import { useState } from "react";
import type { ChangedNeed } from "./compare-shortlists";

export function AdjustmentSummary({
  changed,
  notes,
  dropped,
  sameOrder,
  undo,
}: {
  changed: ChangedNeed[];
  notes: string[];
  /** Homes that left the list, each with why. */
  dropped: string[];
  sameOrder: boolean;
  undo: () => Promise<void>;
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

  return (
    <section
      aria-label="Qué cambió"
      role="status"
      className="space-y-2 rounded border border-current/30 p-3"
    >
      {notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
      {changed.length === 0 ? (
        <p className="font-semibold">
          {notes.length > 0
            ? "No cambiamos nada."
            : "No entendimos qué cambiar. Prueba: «más barato» o «mínimo 70 m²»."}
        </p>
      ) : (
        <>
          <p className="font-semibold">Cambiamos</p>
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
              <ul className="list-disc pl-5">
                {dropped.map((home, position) => (
                  <li key={position}>{home}</li>
                ))}
              </ul>
            </div>
          )}
          {failed && <p role="alert">No pudimos deshacer el cambio.</p>}
          <button type="button" onClick={revert} className="py-1 underline">
            Deshacer
          </button>
        </>
      )}
    </section>
  );
}
