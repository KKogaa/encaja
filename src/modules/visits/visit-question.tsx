"use client";

import { Button } from "@/components/button";
import { Input } from "@/components/field";
import { ErrorNotice } from "@/components/notice";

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
      <fieldset disabled={status === "saving"}>
        <legend className="float-left font-bold leading-[2.875rem]">
          ¿Lo visitarías?
        </legend>
        <div className="flex justify-end gap-2">
          {choices.map((choice) => (
            <Button
              key={choice.label}
              kind="secondary"
              compact
              type="button"
              icon={wouldVisit === choice.wouldVisit ? "check" : undefined}
              aria-pressed={wouldVisit === choice.wouldVisit}
              onClick={() => {
                setWouldVisit(choice.wouldVisit);
                setStatus("editing");
              }}
              className="w-18"
            >
              {choice.label}
            </Button>
          ))}
        </div>
        <div className="clear-both space-y-2 pt-2">
          <Input
            aria-label="Motivo (opcional)"
            placeholder="Motivo (opcional)"
            value={reason}
            maxLength={maxReasonLength}
            onChange={(event) => {
              setReason(event.target.value);
              setStatus("editing");
            }}
            className="w-full"
          />
          {status === "failed" && (
            <ErrorNotice>No se guardó. Inténtalo de nuevo.</ErrorNotice>
          )}
          {status === "saved" ? (
            <p role="status" className="flex min-h-11.5 items-center">
              Respuesta guardada.
            </p>
          ) : (
            <Button
              type="submit"
              kind="secondary"
              compact
              className="w-full"
              disabled={wouldVisit === undefined}
              busy={status === "saving"}
            >
              {status === "saving" ? "Guardando…" : "Guardar respuesta"}
            </Button>
          )}
        </div>
      </fieldset>
    </form>
  );
}
