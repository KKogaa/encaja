"use client";

import { useEffect, useRef, type FormEvent } from "react";
import { ButtonLink, sendButtonClass } from "@/components/button";
import { Hint, Input } from "@/components/field";
import { Icon } from "@/components/icon";
import { Segmented } from "@/components/segmented";
import { operationLabels } from "@/modules/needs/labels";
import { operationSchema, type Operation } from "@/modules/needs/schema";
import { creditsPath } from "@/modules/purchases/schema";
import type { ChatCredits } from "./contract";
import { compactCostLine, CostHint, lacksCredit } from "./cost";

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
  compact = false,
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
  compact?: boolean;
}) {
  const fieldRef = useRef<HTMLInputElement>(null);
  const focusedOnSubmitRef = useRef<HTMLElement | null>(null);
  const questionId = question?.id;
  const describedBy = [
    question?.textId,
    !compact && credits && costId,
    noticeId,
  ]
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

  const compactLine = [
    operation === "buy" && `${operationHints.buy}.`,
    credits && compactCostLine(credits),
    "Una IA en EE. UU. leerá tu texto.",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="sticky bottom-0 z-10 border-t border-line bg-card px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] md:px-8 md:py-3.5">
      <form
        onSubmit={submit}
        className={`mx-auto w-full max-w-[53.75rem] ${compact ? "space-y-1.5" : "space-y-2"}`}
      >
        {!compact && (
          <OperationToggle
            operation={operation}
            onChange={onOperationChange}
            disabled={busy}
          />
        )}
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
            className="min-h-13 min-w-0 flex-1 disabled:border-line disabled:bg-transparent disabled:placeholder:text-foreground"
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
        {compact ? (
          <div className="flex flex-wrap items-center gap-x-3">
            <Hint id={noticeId}>{compactLine}</Hint>
            {credits &&
              lacksCredit(credits) &&
              credits.priceFrom !== undefined && (
                <ButtonLink
                  href={creditsPath()}
                  kind="quiet"
                  size="small"
                  compact
                  className="-ml-3"
                >
                  Comprar créditos
                </ButtonLink>
              )}
          </div>
        ) : (
          <>
            {credits && <CostHint id={costId} credits={credits} />}
            <Hint id={noticeId}>Una IA en EE. UU. leerá tu texto.</Hint>
          </>
        )}
      </form>
    </div>
  );
}
