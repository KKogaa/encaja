"use client";

import { useState, type FormEvent } from "react";
import { maxReasonLength, type Visit } from "./schema";

const choices = [
  { label: "Sí", wouldVisit: true },
  { label: "No", wouldVisit: false },
];

type Status = "editing" | "saving" | "saved" | "failed";

export function VisitQuestion({
  saved,
  save,
}: {
  saved: Visit | undefined;
  save: (visit: Visit) => Promise<void>;
}) {
  const [wouldVisit, setWouldVisit] = useState(saved?.wouldVisit);
  const [reason, setReason] = useState(saved?.reason ?? "");
  const [status, setStatus] = useState<Status>(saved ? "saved" : "editing");

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (wouldVisit === undefined) return;
    setStatus("saving");
    try {
      await save({ wouldVisit, reason });
      setStatus("saved");
    } catch (error) {
      console.warn("The visit answer cannot be saved", error);
      setStatus("failed");
    }
  }

  return (
    <form onSubmit={send}>
      <fieldset disabled={status === "saving"} className="space-y-2">
        <legend className="mb-2 font-semibold">¿Lo visitarías?</legend>
        <div className="flex gap-2">
          {choices.map((choice) => (
            <button
              key={choice.label}
              type="button"
              aria-pressed={wouldVisit === choice.wouldVisit}
              onClick={() => {
                setWouldVisit(choice.wouldVisit);
                setStatus("editing");
              }}
              className="aria-pressed:bg-foreground aria-pressed:text-background flex-1 rounded border border-current/30 px-4 py-2"
            >
              {choice.label}
            </button>
          ))}
        </div>
        <input
          aria-label="Motivo (opcional)"
          placeholder="Motivo (opcional)"
          value={reason}
          maxLength={maxReasonLength}
          onChange={(event) => {
            setReason(event.target.value);
            setStatus("editing");
          }}
          className="w-full rounded border border-current/30 bg-transparent p-3"
        />
        {status === "failed" && (
          <p role="alert">No se guardó. Inténtalo de nuevo.</p>
        )}
        {status === "saved" ? (
          <p role="status">Respuesta guardada.</p>
        ) : (
          <button
            type="submit"
            disabled={wouldVisit === undefined}
            className="w-full rounded border border-current/30 px-4 py-2 font-semibold disabled:opacity-60"
          >
            {status === "saving" ? "Guardando…" : "Guardar respuesta"}
          </button>
        )}
      </fieldset>
    </form>
  );
}
