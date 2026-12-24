"use client";

import { Button } from "@/components/button";
import { Label, Select } from "@/components/field";
import { TextButton } from "@/components/link";
import { ErrorNotice } from "@/components/notice";

import { useState, type FormEvent } from "react";
import { creditCount } from "@/modules/credits/labels";
import { alertLimitSchema, defaultAlertLimit, type AlertLimit } from "./schema";

const messages = {
  idle: "",
  saving: "",
  saved: "Guardado.",
  failed: "No se pudo. Inténtalo de nuevo.",
};

const looks = {
  on: { fields: "flex gap-2", kind: "secondary", compact: true },
  off: { fields: "space-y-3", kind: "primary", compact: false },
} as const;

export function AlertSettings({
  limit,
  save,
  turnOff,
}: {
  limit: AlertLimit | undefined;
  save: (limit: AlertLimit) => Promise<void>;
  turnOff: () => Promise<void>;
}) {
  const [chosen, setChosen] = useState<AlertLimit>(limit ?? defaultAlertLimit);
  const look = looks[limit ? "on" : "off"];
  const [state, setState] = useState<keyof typeof messages>("idle");

  async function change(next: () => Promise<void>) {
    setState("saving");
    try {
      await next();
      setState("saved");
    } catch (error) {
      console.warn("The alerts cannot be changed", error);
      setState("failed");
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void change(() => save(chosen));
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Label htmlFor="alert-limit">Límite de gasto al mes</Label>
      {state === "failed" && <ErrorNotice>{messages.failed}</ErrorNotice>}
      <div className={look.fields}>
        <Select
          id="alert-limit"
          value={chosen}
          onChange={({ target }) => {
            setState("idle");
            setChosen(alertLimitSchema.parse(Number(target.value)));
          }}
          className="w-full"
        >
          {[...alertLimitSchema.values].map((credits) => (
            <option key={credits} value={credits}>
              {creditCount(credits)}
            </option>
          ))}
        </Select>
        <Button
          type="submit"
          kind={look.kind}
          compact={look.compact}
          disabled={state === "saving"}
        >
          {limit ? "Guardar" : "Activar alertas"}
        </Button>
      </div>
      {limit && (
        <TextButton
          type="button"
          onClick={() => change(turnOff)}
          disabled={state === "saving"}
        >
          Desactivar alertas
        </TextButton>
      )}
      <p role="status">{state === "failed" ? "" : messages[state]}</p>
    </form>
  );
}
