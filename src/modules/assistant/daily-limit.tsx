"use client";

import { Button } from "@/components/button";
import { Hint, Label, Select } from "@/components/field";
import { ErrorNotice } from "@/components/notice";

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
  label = "Puede gastar al día",
  spending,
  save,
}: {
  limit: DailyLimit;
  label?: string;
  spending: string;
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
    <form onSubmit={submit} className="space-y-1 md:max-w-95">
      {state === "failed" && <ErrorNotice>{messages.failed}</ErrorNotice>}
      <Label htmlFor="daily-limit">{label}</Label>
      <div className="flex gap-2">
        <Select
          id="daily-limit"
          value={chosen}
          onChange={({ target }) => {
            setState("idle");
            setChosen(dailyLimitSchema.parse(Number(target.value)));
          }}
          className="min-w-0 flex-1"
        >
          {[...dailyLimitSchema.values].map((credits) => (
            <option key={credits} value={credits}>
              {creditCount(credits)}
            </option>
          ))}
        </Select>
        <Button
          type="submit"
          kind="secondary"
          compact
          disabled={state === "saving"}
        >
          {state === "saving" ? "Guardando…" : "Guardar"}
        </Button>
      </div>
      <Hint>{spending}</Hint>
      <p role="status">{state === "failed" ? "" : messages[state]}</p>
    </form>
  );
}
