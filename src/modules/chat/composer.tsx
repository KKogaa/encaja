"use client";

import { useEffect, useRef, type FormEvent } from "react";
import { Hint, Input } from "@/components/field";
import { operationLabels } from "@/modules/needs/labels";
import { operationSchema, type Operation } from "@/modules/needs/schema";
import type { ChatCredits } from "./contract";
import { CostHint } from "./cost";

const fieldId = "chat-message";
const noticeId = "chat-message-notice";
const costId = "chat-message-cost";

const operationHints: Record<Operation, string> = {
  rent: "Por defecto: alquileres",
  buy: "Modo compra activo",
};

function OperationToggle({
  operation,
  onChange,
  disabled,
}: {
  operation: Operation;
  onChange: (operation: Operation) => void;
  disabled: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <div
        role="group"
        aria-label="Operación"
        className="inline-flex overflow-hidden rounded-control border border-line"
      >
        {operationSchema.options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={operation === option}
            disabled={disabled}
            onClick={() => onChange(option)}
            className="min-h-11 cursor-pointer px-4 font-semibold disabled:cursor-not-allowed aria-pressed:bg-primary aria-pressed:text-on-primary"
          >
            {operationLabels[option]}
          </button>
        ))}
      </div>
      <Hint>{operationHints[operation]}</Hint>
    </div>
  );
}

export function Composer({
  value,
  onChange,
  onSubmit,
  maxTextLength,
  placeholder,
  busy,
  credits,
  question,
  operation,
  onOperationChange,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  maxTextLength: number;
  placeholder: string;
  busy: boolean;
  credits?: ChatCredits;
  question?: { id: string; textId: string };
  operation: Operation;
  onOperationChange: (operation: Operation) => void;
}) {
  const fieldRef = useRef<HTMLInputElement>(null);
  const focusedOnSubmitRef = useRef<HTMLElement | null>(null);
  const questionId = question?.id;
  const describedBy = [question?.textId, credits && costId, noticeId]
    .filter(Boolean)
    .join(" ");

  useEffect(() => {
    if (busy) return;
    const focused = focusedOnSubmitRef.current;
    focusedOnSubmitRef.current = null;
    if (document.activeElement === document.body)
      focused?.focus({ preventScroll: true });
  }, [busy]);

  useEffect(() => {
    if (questionId) fieldRef.current?.focus();
  }, [questionId]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !value.trim()) return;
    const focused = document.activeElement;
    focusedOnSubmitRef.current =
      focused instanceof HTMLElement && event.currentTarget.contains(focused)
        ? focused
        : null;
    onSubmit();
  }

  return (
    <div className="sticky bottom-0 border-t border-line bg-card px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] md:px-8 md:py-3.5">
      <form
        onSubmit={submit}
        className="mx-auto w-full max-w-[796px] space-y-1.5"
      >
        <OperationToggle
          operation={operation}
          onChange={onOperationChange}
          disabled={busy}
        />
        <label htmlFor={fieldId} className="sr-only">
          Mensaje
        </label>
        <div className="flex gap-2">
          <Input
            ref={fieldRef}
            id={fieldId}
            aria-describedby={describedBy}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            disabled={busy}
            maxLength={maxTextLength}
            placeholder={placeholder}
            autoComplete="off"
            enterKeyHint="send"
            className="min-h-13 min-w-0 flex-1 disabled:bg-line disabled:placeholder:text-foreground"
          />
          <button
            type="submit"
            aria-label="Enviar"
            disabled={busy}
            className="grid size-13 shrink-0 cursor-pointer place-items-center rounded-control bg-primary text-on-primary disabled:cursor-not-allowed disabled:bg-line disabled:text-foreground"
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="size-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="square"
            >
              <path d="M12 20V5M5.5 11.5L12 5l6.5 6.5" />
            </svg>
          </button>
        </div>
        {credits && <CostHint id={costId} credits={credits} />}
        <Hint id={noticeId}>Una IA en EE. UU. leerá tu texto.</Hint>
      </form>
    </div>
  );
}
