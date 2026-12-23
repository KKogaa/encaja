"use client";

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
    <form onSubmit={send} className="space-y-1">
      <label htmlFor="adjustment" className="block font-medium">
        ¿Qué quieres ajustar?
      </label>
      <div className="flex gap-2">
        <input
          id="adjustment"
          aria-describedby="adjustment-hint"
          value={text}
          onChange={(event) => setText(event.target.value)}
          readOnly={reading}
          maxLength={maxTextLength}
          placeholder="Menos área, pero más barato"
          className="min-w-0 flex-1 rounded border border-current/30 bg-transparent p-3"
        />
        <button
          type="submit"
          disabled={reading || !text.trim()}
          className="bg-foreground text-background rounded px-4 font-semibold disabled:opacity-60"
        >
          {reading ? "Leyendo…" : "Ajustar"}
        </button>
      </div>
      <p id="adjustment-hint" className="text-sm">
        {cost} Una IA en EE. UU. leerá tu texto.
      </p>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
