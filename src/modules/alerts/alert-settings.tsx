"use client";

import { Button } from "@/components/button";
import { Hint, Label, Select } from "@/components/field";
import { TextButton } from "@/components/link";
import { ErrorNotice } from "@/components/notice";

import { useState, type FormEvent } from "react";
import { creditCount } from "@/modules/credits/labels";
import { alertLimitSchema, defaultAlertLimit, type AlertLimit } from "./schema";

const failure = "No se pudo. Inténtalo de nuevo.";

type Action = "activate" | "save" | "turnOff";
type State =
  { step: "idle" | "saved" } | { step: "busy" | "failed"; action: Action };

const busyLabels: Record<Action, string> = {
  activate: "Activando…",
  save: "Guardando…",
  turnOff: "Desactivando…",
};

const looks = {
  on: {
    action: "save",
    label: "Guardar",
    fields: "flex gap-2",
    select: "w-full md:w-65",
    kind: "secondary",
    compact: true,
  },
  off: {
    action: "activate",
    label: "Activar alertas",
    fields: "space-y-3",
    select: "w-full md:block md:w-65",
    kind: "primary",
    compact: false,
  },
} as const;

export function AlertSettings({
  limit,
  spending,
  save,
  turnOff,
}: {
  limit: AlertLimit | undefined;
  spending: string;
  save: (limit: AlertLimit) => Promise<void>;
  turnOff: () => Promise<void>;
}) {
  const [chosen, setChosen] = useState<AlertLimit>(limit ?? defaultAlertLimit);
  const look = looks[limit ? "on" : "off"];
  const [state, setState] = useState<State>({ step: "idle" });
  const busy = state.step === "busy" ? state.action : undefined;
  const failed = state.step === "failed" ? state.action : undefined;

  async function change(action: Action, next: () => Promise<void>) {
    setState({ step: "busy", action });
    try {
      await next();
      setState({ step: "saved" });
    } catch (error) {
      console.warn("The alerts cannot be changed", error);
      setState({ step: "failed", action });
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void change(look.action, () => save(chosen));
  }

  const submitError = failed === look.action && (
    <ErrorNotice>{failure}</ErrorNotice>
  );

  return (
    <form onSubmit={submit} className="space-y-3">
      <Label htmlFor="alert-limit">Límite de gasto al mes</Label>
      {limit && submitError}
      <div className={look.fields}>
        <Select
          id="alert-limit"
          value={chosen}
          disabled={busy !== undefined}
          onChange={({ target }) => {
            setState({ step: "idle" });
            setChosen(alertLimitSchema.parse(Number(target.value)));
          }}
          className={look.select}
        >
          {[...alertLimitSchema.values].map((credits) => (
            <option key={credits} value={credits}>
              {creditCount(credits)}
            </option>
          ))}
        </Select>
        {!limit && submitError}
        <Button
          type="submit"
          kind={look.kind}
          compact={look.compact}
          disabled={busy !== undefined}
          busy={busy === look.action}
        >
          {busy === look.action ? busyLabels[look.action] : look.label}
        </Button>
      </div>
      <Hint>{spending}</Hint>
      {limit && (
        <>
          {failed === "turnOff" && <ErrorNotice>{failure}</ErrorNotice>}
          <TextButton
            type="button"
            onClick={() => change("turnOff", turnOff)}
            disabled={busy !== undefined}
          >
            {busy === "turnOff" ? busyLabels.turnOff : "Desactivar alertas"}
          </TextButton>
        </>
      )}
      <p role="status" className="empty:-mt-3">
        {state.step === "saved" ? "Guardado." : ""}
      </p>
    </form>
  );
}
