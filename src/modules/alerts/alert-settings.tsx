"use client";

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
  on: {
    fields: "flex gap-2",
    submit: "border border-current/30 px-4",
  },
  off: {
    fields: "space-y-3",
    submit: "bg-foreground text-background w-full px-4 py-3",
  },
};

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
      <label htmlFor="alert-limit" className="block">
        Límite de gasto al mes
      </label>
      <div className={look.fields}>
        <select
          id="alert-limit"
          value={chosen}
          onChange={({ target }) => {
            setState("idle");
            setChosen(alertLimitSchema.parse(Number(target.value)));
          }}
          className="w-full rounded border border-current/30 bg-transparent p-3"
        >
          {[...alertLimitSchema.values].map((credits) => (
            <option key={credits} value={credits}>
              {creditCount(credits)}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={state === "saving"}
          className={`rounded font-semibold disabled:opacity-60 ${look.submit}`}
        >
          {limit ? "Guardar" : "Activar alertas"}
        </button>
      </div>
      {limit && (
        <button
          type="button"
          onClick={() => change(turnOff)}
          disabled={state === "saving"}
          className="underline disabled:opacity-60"
        >
          Desactivar alertas
        </button>
      )}
      <p role="status">{messages[state]}</p>
    </form>
  );
}
