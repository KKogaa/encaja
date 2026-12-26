"use client";

import type { FormEvent } from "react";
import { Button } from "@/components/button";
import { Hint, Input, Label } from "@/components/field";
import type { ChatCredits } from "./contract";
import { CostHint } from "./cost";

export function Composer({
  value,
  onChange,
  onSubmit,
  maxTextLength,
  placeholder = "Menos área, pero más barato",
  busy = false,
  sticky = true,
  kind = "primary",
  showAiNotice = false,
  credits,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  maxTextLength: number;
  placeholder?: string;
  busy?: boolean;
  sticky?: boolean;
  kind?: "primary" | "secondary";
  showAiNotice?: boolean;
  credits?: ChatCredits;
}) {
  const hintIds = [
    showAiNotice && "chat-follow-up-hint",
    credits && "chat-follow-up-cost",
  ]
    .filter(Boolean)
    .join(" ");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !value.trim()) return;
    onSubmit();
  }

  const form = (
    <form onSubmit={submit} className="space-y-1.5">
      <Label htmlFor="chat-follow-up">¿Qué quieres ajustar?</Label>
      <div className="flex gap-2">
        <Input
          id="chat-follow-up"
          aria-describedby={hintIds || undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          readOnly={busy}
          maxLength={maxTextLength}
          placeholder={placeholder}
          className="min-w-0 flex-1"
        />
        <Button
          type="submit"
          compact
          kind={kind}
          disabled={busy || !value.trim()}
        >
          {busy ? "Ajustando…" : "Ajustar"}
        </Button>
      </div>
      {showAiNotice && (
        <Hint id="chat-follow-up-hint">Una IA en EE. UU. leerá tu texto.</Hint>
      )}
      {credits && <CostHint id="chat-follow-up-cost" credits={credits} />}
    </form>
  );

  if (!sticky) return form;

  return (
    <div className="sticky bottom-0 border-t border-line bg-card px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] md:px-8 md:py-3.5">
      <div className="mx-auto w-full max-w-[796px]">{form}</div>
    </div>
  );
}
