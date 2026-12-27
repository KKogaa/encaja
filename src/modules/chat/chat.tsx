"use client";

import { useRouter } from "next/navigation";
import { TextButton, TextLink } from "@/components/link";
import type { District } from "@/modules/districts/schema";
import type { Operation, SearchNeeds } from "@/modules/needs/schema";
import type { Explain } from "@/modules/shortlist/matches";
import { Composer } from "./composer";
import type { ChatCredits } from "./contract";
import { EmptyOpening, Greeting, NeedsOpening } from "./opening";
import { answerLineId, CollapsedTurn, Turn, type AccountTurn } from "./turn";
import {
  isSaleSelection,
  useChat,
  type RunPhase,
  type SelectionState,
} from "./use-chat";

export type ChatAccount = AccountTurn & {
  mark: string;
  credits: ChatCredits;
  paid: boolean;
};

const placeholders = {
  empty: "Ej.: 2 cuartos en Lince, S/ 2500",
  needs: "O escribe qué cambiar: más barato",
  question: "Escribe tu respuesta",
  answered: "Menos área, pero más barato",
  nothingFits: "Más presupuesto",
};

const emptyBuyPlaceholder = "Ej.: Surco hasta US$ 150,000";

function placeholderFor(
  phase: RunPhase | undefined,
  shown: SearchNeeds | undefined,
  lastSelection: SelectionState | undefined,
  operation: Operation,
): string {
  if (phase?.status === "question") return placeholders.question;
  if (!shown)
    return operation === "buy" ? emptyBuyPlaceholder : placeholders.empty;
  if (!phase) return placeholders.needs;
  const result =
    lastSelection && !isSaleSelection(lastSelection)
      ? lastSelection.shortlist?.result
      : lastSelection?.sales.result;
  return result?.status === "nothing_fits"
    ? placeholders.nothingFits
    : placeholders.answered;
}

export function Chat({
  initialDraft,
  savedNeeds,
  needsToSave,
  account,
  maxTextLength,
  districts,
  explain,
}: {
  initialDraft?: string;
  savedNeeds?: SearchNeeds;
  needsToSave?: SearchNeeds;
  account?: ChatAccount;
  maxTextLength: number;
  districts: District[];
  explain: Explain;
}) {
  const router = useRouter();
  const chat = useChat({
    initialDraft,
    savedNeeds,
    hasNeedsToSave: needsToSave !== undefined,
    account,
    districts,
    onAccountChange: router.refresh,
  });
  const { current, credits } = chat;
  const phase = current?.phase;
  const unsaved =
    chat.hasSavedNeeds || chat.startingOver ? undefined : needsToSave;
  const openingNeeds = chat.savedNeeds ?? unsaved;
  const firstTurn = chat.history[0] ?? current;
  const costInThread = current
    ? phase?.status === "refused"
    : openingNeeds === undefined;

  return (
    <div
      data-conversation={current ? "" : undefined}
      className="flex flex-1 flex-col"
    >
      <section
        role="region"
        aria-label="Búsqueda de opciones"
        className="mx-auto flex w-full max-w-[860px] flex-1 flex-col gap-2.5 px-5 pt-4 pb-6 md:gap-3 md:px-8 md:pt-7 md:pb-8"
      >
        {firstTurn && <Greeting again={firstTurn.intent !== "describe"} />}
        {!current && openingNeeds && (
          <NeedsOpening
            needs={openingNeeds}
            toSave={unsaved !== undefined}
            districts={districts}
            credits={credits}
            onOpenHomes={chat.openHomes}
          />
        )}
        {!current && !openingNeeds && (
          <EmptyOpening districts={districts} credits={credits} />
        )}
        {chat.history.map((turn) => (
          <CollapsedTurn key={turn.id} turn={turn} />
        ))}
        {current && (
          <Turn
            key={current.id}
            turn={current}
            fallbackSelection={chat.lastSelection}
            hasSavedNeeds={chat.hasSavedNeeds}
            districts={districts}
            explain={explain}
            account={account}
            credits={credits}
            onRetry={chat.retry}
            onOpenHomes={chat.openHomes}
            onUndo={chat.undo}
            onFillForm={chat.keepForForm}
            onSuggest={chat.sendSuggestion}
          />
        )}
        <div className="flex flex-wrap items-center gap-x-5">
          {!current && openingNeeds && (
            <TextLink href="/necesidades" layout="standalone">
              Cambiar lo que necesito
            </TextLink>
          )}
          {current || openingNeeds ? (
            <TextButton type="button" onClick={chat.startOver}>
              Empezar de nuevo
            </TextButton>
          ) : (
            <TextLink
              href={
                chat.hasSavedNeeds ? "/necesidades?editar=1" : "/necesidades"
              }
              layout="standalone"
              onClick={chat.keepForForm}
            >
              Llenar el formulario
            </TextLink>
          )}
          <TextLink href="/creditos" layout="standalone">
            Cuánto cuesta
          </TextLink>
        </div>
      </section>
      <Composer
        value={chat.draft}
        onChange={chat.write}
        onSubmit={chat.submit}
        maxTextLength={maxTextLength}
        placeholder={placeholderFor(
          phase,
          chat.savedNeeds,
          chat.lastSelection,
          chat.operation,
        )}
        operation={chat.operation}
        onOperationChange={chat.chooseOperation}
        busy={phase?.status === "working"}
        credits={costInThread ? undefined : credits}
        question={
          phase?.status === "question"
            ? { id: phase.interruptId, textId: answerLineId }
            : undefined
        }
      />
    </div>
  );
}
