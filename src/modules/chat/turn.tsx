"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, ButtonLink } from "@/components/button";
import { Input } from "@/components/field";
import { TextLink } from "@/components/link";
import { ErrorNotice, WaitNotice, waitClass } from "@/components/notice";
import type { District } from "@/modules/districts/schema";
import { homesNotLoaded } from "@/modules/shared-listings/labels";
import { AdjustmentSummary } from "@/modules/shortlist/adjustment-summary";
import { LoadingHomes } from "@/modules/shortlist/loading-homes";
import { Matches, type Explain } from "@/modules/shortlist/matches";
import { RateNote } from "@/modules/shortlist/rate-note";
import { mostExcluding } from "@/modules/shortlist/result-text";
import {
  readStoredVisits,
  storeVisit,
  visitsIn,
} from "@/modules/visits/storage";
import type { Visit } from "@/modules/visits/schema";
import type { ChatIntent } from "./contract";
import { incompleteMessage } from "./missing-needs";
import { NeedGroups, Understood } from "./understood";
import {
  selectionLine,
  type ActiveTurn,
  type SelectionState,
  type TurnSummary,
} from "./use-chat";

export function Message({
  text,
  scrollOnMount = false,
}: {
  text: string;
  scrollOnMount?: boolean;
}) {
  const ref = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (scrollOnMount) {
      ref.current?.scrollIntoView?.({ block: "start", behavior: "instant" });
    }
  }, [scrollOnMount]);

  return (
    <p
      ref={ref}
      className="max-w-[85%] self-end rounded-card bg-card px-3.5 py-2.5 md:max-w-[60%]"
    >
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

export function CollapsedTurn({ turn }: { turn: TurnSummary }) {
  return (
    <div className="flex flex-col gap-3 md:gap-3.5">
      <Message text={turn.text} />
      {turn.asked && (
        <>
          <p className="text-muted">{turn.asked.question}</p>
          <Message text={turn.asked.answer} />
        </>
      )}
      <p className="text-muted">{turn.line}</p>
    </div>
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
  intent,
  formHref,
  maxTextLength,
  onAnswer,
  onFillForm,
}: {
  question: string;
  intent: ChatIntent;
  formHref: string;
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
          {intent === "change" ? "Ajustar" : "Ver mis opciones"}
        </Button>
        <TextLink href={formHref} layout="centered" onClick={onFillForm}>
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

function SelectionHomes({
  selection,
  previous,
  explain,
  answers,
}: {
  selection: SelectionState;
  previous?: Parameters<typeof Matches>[0]["previous"];
  explain: Explain;
  answers: Parameters<typeof Matches>[0]["answers"];
}) {
  return (
    <>
      {selection.shortlist?.result.status === "ranked" && (
        <>
          <Matches
            matches={selection.shortlist.result.matches}
            previous={previous}
            currency={selection.needs.budget.currency}
            explain={explain}
            answers={answers}
          />
          {selection.shortlist.rate !== "unavailable" && (
            <RateNote rate={selection.shortlist.rate} />
          )}
          <TextLink href="/opciones" layout="centered">
            Comparar o agregar avisos
          </TextLink>
        </>
      )}
      {selection.shortlist?.result.status === "no_listings" && (
        <TextLink href="/avisos" layout="centered">
          Agregar un aviso
        </TextLink>
      )}
    </>
  );
}

function AllNeedsDetails({
  draft,
  districts,
}: {
  draft: ActiveTurn["understood"] extends undefined
    ? never
    : NonNullable<ActiveTurn["understood"]>["draft"];
  districts: District[];
}) {
  return (
    <details className="open:w-full">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center font-semibold text-primary underline decoration-[1.5px] underline-offset-4 hover:decoration-[2.5px] [&::-webkit-details-marker]:hidden">
        Ver todo lo que pediste
      </summary>
      <div className="mt-2 space-y-2 border-t border-line pt-2.5">
        <NeedGroups needs={draft} districts={districts} />
      </div>
    </details>
  );
}

export function Turn({
  turn,
  fallbackSelection,
  hasSavedNeeds,
  districts,
  explain,
  maxTextLength,
  onAnswer,
  onRetry,
  onUndo,
  onFillForm,
}: {
  turn: ActiveTurn;
  fallbackSelection?: SelectionState;
  hasSavedNeeds: boolean;
  districts: District[];
  explain: Explain;
  maxTextLength: number;
  onAnswer: (reply: string) => void;
  onRetry: () => void;
  onUndo: () => Promise<void>;
  onFillForm: () => void;
}) {
  const { phase, understood } = turn;
  const answers = {
    saved: visitsIn(readStoredVisits() ?? null),
    save: keepInBrowser,
  };
  const formHref = hasSavedNeeds ? "/necesidades?editar=1" : "/necesidades";
  const editHref =
    phase.status === "selection" || hasSavedNeeds
      ? "/necesidades?editar=1"
      : "/necesidades";

  const keepHomesVisible =
    turn.intent === "change" &&
    fallbackSelection !== undefined &&
    (phase.status === "question" ||
      phase.status === "unchanged" ||
      phase.status === "failed" ||
      phase.status === "limited" ||
      phase.status === "reload");

  return (
    <div className="flex flex-col gap-3 md:gap-3.5">
      <Message text={turn.text} scrollOnMount />

      {turn.asked && (
        <>
          <p className="text-muted">{turn.asked.question}</p>
          <Message text={turn.asked.answer} />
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
                href={formHref}
                layout="standalone"
                className="text-inherit"
                onClick={onFillForm}
              >
                Llenar el formulario
              </TextLink>
            </WaitNotice>
          )}
          {turn.intent === "describe" && understood ? (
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
          intent={turn.intent}
          formHref={formHref}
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
              editHref={formHref}
              onEdit={onFillForm}
            />
          )}
          <ButtonLink href={formHref} onClick={onFillForm}>
            Llenar el formulario
          </ButtonLink>
        </>
      )}

      {phase.status === "unchanged" && (
        <>
          <AnswerLine text="No cambiamos nada." />
          <WaitNotice role="status" aria-label="Qué cambió">
            {phase.notes.length > 0 ? (
              phase.notes.map((note) => <p key={note}>{note}</p>)
            ) : (
              <p>
                No entendimos qué cambiar. Prueba: «más barato» o «mínimo 70
                m²».
              </p>
            )}
          </WaitNotice>
        </>
      )}

      {phase.status === "selection" && (
        <>
          {selectionLine(phase.selection) && (
            <AnswerLine text={selectionLine(phase.selection)!} />
          )}
          {phase.selection.extractoUnavailable && (
            <ErrorNotice>{homesNotLoaded}</ErrorNotice>
          )}
          {phase.selection.saveFailed && (
            <ErrorNotice>Tu navegador no permite guardar.</ErrorNotice>
          )}
          {phase.selection.ownUnreadable && (
            <ErrorNotice>
              No pudimos leer los avisos de este navegador.
            </ErrorNotice>
          )}
          {phase.selection.shortlist?.rate === "unavailable" && (
            <RateNote rate={phase.selection.shortlist.rate} />
          )}
          {phase.selection.shortlist?.result.status === "nothing_fits" && (
            <WaitNotice role="status">
              {mostExcluding(phase.selection.shortlist.result)}
            </WaitNotice>
          )}
          {phase.comparison ? (
            <AdjustmentSummary
              changed={phase.comparison.changed}
              notes={phase.notes}
              dropped={phase.comparison.dropped}
              sameOrder={phase.comparison.sameOrder}
              undo={onUndo}
              details={
                understood && (
                  <AllNeedsDetails
                    draft={understood.draft}
                    districts={districts}
                  />
                )
              }
            />
          ) : (
            understood && (
              <Understood
                understood={understood}
                districts={districts}
                editHref={editHref}
              />
            )
          )}
          <SelectionHomes
            selection={phase.selection}
            previous={phase.comparison?.previous}
            explain={explain}
            answers={answers}
          />
        </>
      )}

      {phase.status === "failed" && (
        <>
          <ErrorNotice>
            {phase.stage === "read"
              ? turn.intent === "change"
                ? "No pudimos leerlo. Inténtalo otra vez."
                : "No pudimos leerlo."
              : "No se pudo. Inténtalo otra vez."}
          </ErrorNotice>
          <div className="flex flex-col gap-2 md:items-start">
            {phase.stage === "read" && turn.intent === "describe" ? (
              <>
                <ButtonLink href={formHref} onClick={onFillForm}>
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
                  href={formHref}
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
            <TextLink href={formHref} layout="centered" onClick={onFillForm}>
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

      {keepHomesVisible && fallbackSelection && (
        <SelectionHomes
          selection={fallbackSelection}
          explain={explain}
          answers={answers}
        />
      )}
    </div>
  );
}
