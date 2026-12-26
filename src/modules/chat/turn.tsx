"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, ButtonLink } from "@/components/button";
import { Input } from "@/components/field";
import { TextLink } from "@/components/link";
import { ErrorNotice, WaitNotice, waitClass } from "@/components/notice";
import type { District } from "@/modules/districts/schema";
import { homesNotLoaded } from "@/modules/shared-listings/labels";
import { LoadingHomes } from "@/modules/shortlist/loading-homes";
import { Matches, type Explain } from "@/modules/shortlist/matches";
import { RateNote } from "@/modules/shortlist/rate-note";
import { mostExcluding } from "@/modules/shortlist/result-text";
import {
  storeVisit,
  visitsIn,
  readStoredVisits,
} from "@/modules/visits/storage";
import type { Visit } from "@/modules/visits/schema";
import type { UnderstoodState } from "./contract";
import { incompleteMessage } from "./missing-needs";
import { Understood } from "./understood";
import type { RunPhase } from "./use-chat";

function Message({ text }: { text: string }) {
  return (
    <p className="max-w-[85%] self-end rounded-card bg-card px-3.5 py-2.5 md:max-w-[60%]">
      <span className="sr-only">Tú: </span>
      {text}
    </p>
  );
}

function AnswerLine({ text }: { text: string }) {
  return (
    <p role="status" className="font-semibold">
      {text}
    </p>
  );
}

function UnderstoodSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="space-y-3 rounded-card bg-card p-4 md:p-5.5"
    >
      <div className="h-4.5 w-28 rounded bg-line" />
      <div className="h-4 w-60 max-w-full rounded bg-line" />
      <div className="h-4 w-38 max-w-full rounded bg-line" />
    </div>
  );
}

function QuestionForm({
  question,
  maxTextLength,
  onAnswer,
  onFillForm,
}: {
  question: string;
  maxTextLength: number;
  onAnswer: (reply: string) => void;
  onFillForm: () => void;
}) {
  const [reply, setReply] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, [question]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reply.trim()) return;
    onAnswer(reply);
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="space-y-2">
        <label htmlFor="chat-question" className={`block ${waitClass}`}>
          {question}
        </label>
        <Input
          ref={inputRef}
          id="chat-question"
          value={reply}
          onChange={(event) => setReply(event.target.value)}
          maxLength={maxTextLength}
          className="w-full"
        />
      </div>
      <div className="flex flex-col gap-2 md:items-start">
        <Button type="submit" disabled={!reply.trim()}>
          Ver mis opciones
        </Button>
        <TextLink href="/necesidades" layout="centered" onClick={onFillForm}>
          Llenar el formulario
        </TextLink>
      </div>
    </form>
  );
}

async function keepInBrowser(listingId: string, visit: Visit) {
  if (!storeVisit(listingId, visit))
    throw new Error("The browser does not allow saving");
}

function resultLine(
  phase: Extract<RunPhase, { status: "selection" }>,
): string | undefined {
  const result = phase.shortlist?.result;
  if (!result) return undefined;
  if (result.status === "no_listings") return "Aún no tienes avisos.";
  if (result.status === "nothing_fits") return "Ningún aviso encaja.";
  return result.matches.length === 1
    ? "Solo este aviso encaja."
    : `Estos ${result.matches.length} avisos encajan mejor.`;
}

export function Turn({
  text,
  asked,
  understood,
  phase,
  districts,
  explain,
  maxTextLength,
  onAnswer,
  onRetry,
  onFillForm,
}: {
  text: string;
  asked?: { question: string; answer: string };
  understood?: UnderstoodState;
  phase: RunPhase;
  districts: District[];
  explain: Explain;
  maxTextLength: number;
  onAnswer: (reply: string) => void;
  onRetry: () => void;
  onFillForm: () => void;
}) {
  const answers = {
    saved: visitsIn(readStoredVisits() ?? null),
    save: keepInBrowser,
  };
  const editHref =
    phase.status === "selection" ? "/necesidades?editar=1" : "/necesidades";

  return (
    <div className="flex flex-col gap-3 md:gap-3.5">
      <Message text={text} />

      {asked && (
        <>
          <p className="text-muted">{asked.question}</p>
          <Message text={asked.answer} />
        </>
      )}

      {phase.status === "working" && (
        <>
          <AnswerLine
            text={
              phase.stage === "search"
                ? "Buscando avisos…"
                : "Leyendo lo que escribiste…"
            }
          />
          {phase.slow && (
            <WaitNotice role="status" className="space-y-1">
              <p>Está tardando más de lo normal.</p>
              <TextLink
                href="/necesidades"
                layout="standalone"
                className="text-inherit"
                onClick={onFillForm}
              >
                Llenar el formulario
              </TextLink>
            </WaitNotice>
          )}
          {understood ? (
            <Understood
              understood={understood}
              districts={districts}
              editHref={editHref}
              onEdit={onFillForm}
            />
          ) : (
            <UnderstoodSkeleton />
          )}
          <LoadingHomes />
        </>
      )}

      {phase.status === "question" && (
        <QuestionForm
          question={phase.question}
          maxTextLength={maxTextLength}
          onAnswer={onAnswer}
          onFillForm={onFillForm}
        />
      )}

      {phase.status === "incomplete" && (
        <>
          <WaitNotice role="status">
            {incompleteMessage(phase.missing)}
          </WaitNotice>
          {understood && (
            <Understood
              understood={understood}
              districts={districts}
              editHref="/necesidades"
              onEdit={onFillForm}
            />
          )}
          <ButtonLink href="/necesidades" onClick={onFillForm}>
            Llenar el formulario
          </ButtonLink>
        </>
      )}

      {phase.status === "selection" && (
        <>
          {resultLine(phase) && <AnswerLine text={resultLine(phase)!} />}
          {phase.extractoUnavailable && (
            <ErrorNotice>{homesNotLoaded}</ErrorNotice>
          )}
          {phase.saveFailed && (
            <ErrorNotice>Tu navegador no permite guardar.</ErrorNotice>
          )}
          {phase.ownUnreadable && (
            <ErrorNotice>
              No pudimos leer los avisos de este navegador.
            </ErrorNotice>
          )}
          {phase.shortlist?.rate === "unavailable" && (
            <RateNote rate={phase.shortlist.rate} />
          )}
          {phase.shortlist?.result.status === "nothing_fits" && (
            <WaitNotice role="status">
              {mostExcluding(phase.shortlist.result)}
            </WaitNotice>
          )}
          {understood && (
            <Understood
              understood={understood}
              districts={districts}
              editHref={editHref}
            />
          )}
          {phase.shortlist?.result.status === "ranked" && (
            <>
              <Matches
                matches={phase.shortlist.result.matches}
                currency={phase.needs.budget.currency}
                explain={explain}
                answers={answers}
              />
              {phase.shortlist.rate !== "unavailable" && (
                <RateNote rate={phase.shortlist.rate} />
              )}
              <TextLink href="/opciones" layout="centered">
                Comparar o agregar avisos
              </TextLink>
            </>
          )}
          {phase.shortlist?.result.status === "no_listings" && (
            <TextLink href="/avisos" layout="centered">
              Agregar un aviso
            </TextLink>
          )}
        </>
      )}

      {phase.status === "failed" && (
        <>
          <ErrorNotice>
            {phase.stage === "read"
              ? "No pudimos leerlo."
              : "No se pudo. Inténtalo otra vez."}
          </ErrorNotice>
          <div className="flex flex-col gap-2 md:items-start">
            {phase.stage === "read" ? (
              <>
                <ButtonLink href="/necesidades" onClick={onFillForm}>
                  Llenar el formulario
                </ButtonLink>
                <Button type="button" kind="secondary" onClick={onRetry}>
                  Reintentar
                </Button>
              </>
            ) : (
              <>
                <Button type="button" onClick={onRetry}>
                  Reintentar
                </Button>
                <TextLink
                  href="/necesidades"
                  layout="centered"
                  onClick={onFillForm}
                >
                  Llenar el formulario
                </TextLink>
              </>
            )}
          </div>
        </>
      )}

      {phase.status === "limited" && (
        <>
          <WaitNotice role="alert">
            Hiciste muchos pedidos seguidos. Espera un momento e inténtalo otra
            vez.
          </WaitNotice>
          <div className="flex flex-col gap-2 md:items-start">
            <Button type="button" onClick={onRetry}>
              Reintentar
            </Button>
            <TextLink
              href="/necesidades"
              layout="centered"
              onClick={onFillForm}
            >
              Llenar el formulario
            </TextLink>
          </div>
        </>
      )}

      {phase.status === "reload" && (
        <>
          <WaitNotice role="alert">
            Actualizamos encaja. Recarga la página: tu texto se conserva.
          </WaitNotice>
          <Button type="button" onClick={() => window.location.reload()}>
            Recargar
          </Button>
        </>
      )}
    </div>
  );
}
