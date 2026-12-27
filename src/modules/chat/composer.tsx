"use client";

import { useEffect, useRef, type FormEvent } from "react";
import { Hint, Input } from "@/components/field";
import { Icon } from "@/components/icon";
import { Segmented } from "@/components/segmented";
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

const sendButtonClass =
  "grid size-13 shrink-0 cursor-pointer place-items-center rounded-control border-[1.5px] border-action-edge bg-action text-on-action shadow-[inset_0_-4px_0_var(--page-action-edge)] transition-colors duration-[120ms] motion-reduce:transition-none not-disabled:hover:bg-action-hover not-disabled:active:bg-action-pressed not-disabled:active:shadow-none disabled:cursor-default disabled:border-line disabled:bg-transparent disabled:text-muted disabled:shadow-none";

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
    <div className="flex flex-col items-start gap-1">
      <div className="w-[13.125rem] [&_legend]:sr-only">
        <Segmented
          legend="Operación"
          name="operation"
          options={operationSchema.options.map((option) => ({
            value: option,
            label: operationLabels[option],
          }))}
          value={operation}
          onChange={(next) => onChange(operationSchema.parse(next))}
          disabled={disabled}
        />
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
    <div className="sticky bottom-0 z-10 border-t border-line bg-card px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] md:px-8 md:py-3.5">
      <form
        onSubmit={submit}
        className="mx-auto w-full max-w-[53.75rem] space-y-2"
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
            className="min-h-13 min-w-0 flex-1 disabled:border-line disabled:bg-line disabled:placeholder:text-foreground"
          />
          <button
            type="submit"
            aria-label="Enviar"
            disabled={busy}
            className={sendButtonClass}
          >
            <Icon name="arrow-up" />
          </button>
        </div>
        {credits && <CostHint id={costId} credits={credits} />}
        <Hint id={noticeId}>Una IA en EE. UU. leerá tu texto.</Hint>
      </form>
    </div>
  );
}
