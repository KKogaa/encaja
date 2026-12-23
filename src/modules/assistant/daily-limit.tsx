"use client";

import { useState, type FormEvent } from "react";
import { creditCount } from "@/modules/credits/labels";
import { dailyLimitSchema, type DailyLimit } from "./schema";

const messages = {
  idle: "",
  saving: "",
  saved: "Guardado.",
  failed: "No se pudo. Inténtalo de nuevo.",
};

export function DailyLimitForm({
  limit,
  save,
}: {
  limit: DailyLimit;
  save: (limit: DailyLimit) => Promise<void>;
}) {
  const [chosen, setChosen] = useState(limit);
  const [state, setState] = useState<keyof typeof messages>("idle");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setState("saving");
    try {
      await save(chosen);
      setState("saved");
    } catch (error) {
      console.warn("The daily limit cannot be saved", error);
      setState("failed");
    }
  }

  return (
    <form onSubmit={submit} className="space-y-1">
      <label htmlFor="daily-limit" className="block">
        Puede gastar al día
      </label>
      <div className="flex gap-2">
        <select
          id="daily-limit"
          value={chosen}
          onChange={({ target }) => {
            setState("idle");
            setChosen(dailyLimitSchema.parse(Number(target.value)));
          }}
          className="flex-1 rounded border border-current/30 bg-transparent p-3"
        >
          {[...dailyLimitSchema.values].map((credits) => (
            <option key={credits} value={credits}>
              {creditCount(credits)}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={state === "saving"}
          className="rounded border border-current/30 px-4 font-semibold disabled:opacity-60"
        >
          Guardar
        </button>
      </div>
      <p role="status">{messages[state]}</p>
    </form>
  );
}
