"use client";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Hint, Input, Label } from "@/components/field";
import { ErrorNotice } from "@/components/notice";

import { useState, type FormEvent } from "react";
import type { AdjustRequest, Adjuster } from "./adjust-request";

type Status = "writing" | "reading" | "unread" | "unsaved";

const errors: Partial<Record<Status, string>> = {
  unread: "No pudimos leerlo. Inténtalo otra vez.",
  unsaved: "No pudimos guardar el cambio.",
};

export function AdjustForm({
  adjuster: { read, maxTextLength },
  cost,
  apply,
}: {
  adjuster: Adjuster;
  cost?: string;
  apply: (request: AdjustRequest) => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [status, setStatus] = useState<Status>("writing");
  const reading = status === "reading";
  const error = errors[status];

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("reading");
    let step: Status = "unread";
    try {
      const result = await read({ text });
      if (result.status === "failed") return setStatus(step);
      step = "unsaved";
      await apply(result.request);
      setText("");
      setStatus("writing");
    } catch (cause) {
      console.warn("The adjustment cannot be made", step, cause);
      setStatus(step);
    }
  }

  return (
    <Card>
      <form onSubmit={send} className="space-y-1.5">
        <Label htmlFor="adjustment">¿Qué quieres ajustar?</Label>
        {error && <ErrorNotice>{error}</ErrorNotice>}
        <div className="flex gap-2">
          <Input
            id="adjustment"
            aria-describedby="adjustment-hint"
            value={text}
            onChange={(event) => setText(event.target.value)}
            readOnly={reading}
            maxLength={maxTextLength}
            placeholder="Menos área, pero más barato"
            className="min-w-0 flex-1"
          />
          <Button
            type="submit"
            kind="secondary"
            compact
            disabled={!text.trim()}
            busy={reading}
          >
            {reading ? "Leyendo…" : "Ajustar"}
          </Button>
        </div>
        <div id="adjustment-hint">
          <Hint>
            {cost && <span>{cost} </span>}
            <span>Una IA en EE. UU. leerá tu texto.</span>
          </Hint>
        </div>
      </form>
    </Card>
  );
}
