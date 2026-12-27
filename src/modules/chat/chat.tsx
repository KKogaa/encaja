"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/button";
import { PlaceTile } from "@/components/tile";
import type { District } from "@/modules/districts/schema";
import type { Operation, SearchNeeds } from "@/modules/needs/schema";
import type { Explain } from "@/modules/shortlist/matches";
import { Composer } from "./composer";
import type { ChatCredits } from "./contract";
import { EmptyOpening, Greeting, NeedsOpening } from "./opening";
import { answerLineId, CollapsedTurn, Turn, type AccountTurn } from "./turn";
import { SearchCard } from "./understood";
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

const shortcutPlaces = [
  { href: "/opciones", label: "Opciones", place: "opciones" },
  { href: "/avisos", label: "Avisos", place: "avisos" },
  { href: "/comparar", label: "Comparar", place: "comparar" },
] as const;

const alertsShortcut = {
  href: "/alertas",
  label: "Alertas",
  place: "alertas",
} as const;

function PhoneShortcuts({ alerts }: { alerts: boolean }) {
  const items = alerts ? [...shortcutPlaces, alertsShortcut] : shortcutPlaces;
  return (
    <nav
      aria-label="Accesos rápidos"
      className={`mb-1 grid gap-2.5 bar:hidden ${alerts ? "grid-cols-4" : "grid-cols-3"}`}
    >
      {items.map(({ href, label, place }) => (
        <Link
          key={href}
          href={href}
          className="flex flex-col gap-1.25 text-center text-sm font-semibold hover:[&_span]:underline"
        >
          <PlaceTile
            place={place}
            className="aspect-[1.3] w-full rounded-control"
          />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}

export function Chat({
  initialDraft,
  savedNeeds,
  needsToSave,
  account,
  alerts = false,
  maxTextLength,
  districts,
  explain,
}: {
  initialDraft?: string;
  savedNeeds?: SearchNeeds;
  needsToSave?: SearchNeeds;
  account?: ChatAccount;
  alerts?: boolean;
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
  const [startedWithNeeds] = useState(
    () => (savedNeeds ?? needsToSave) !== undefined,
  );
  const unsaved =
    chat.hasSavedNeeds || chat.startingOver ? undefined : needsToSave;
  const openingNeeds = chat.savedNeeds ?? unsaved;
  const returning =
    startedWithNeeds && !chat.startingOver && openingNeeds !== undefined;
  const firstTurn = chat.history[0] ?? current;
  const costInThread = current
    ? phase?.status === "refused"
    : openingNeeds === undefined;
  const searchNeeds = returning ? openingNeeds : undefined;
  const searchNotes = current?.understood;
  const editHref = chat.hasSavedNeeds
    ? "/necesidades?editar=1"
    : "/necesidades";

  return (
    <div
      data-returning={returning ? "" : undefined}
      data-conversation={current ? "" : undefined}
      className="flex flex-1 flex-col"
    >
      <section
        role="region"
        aria-label="Búsqueda de opciones"
        className={`mx-auto flex w-full max-w-[57.75rem] flex-1 flex-col gap-2.5 px-5 pb-6 md:gap-3 md:px-8 md:pb-8 ${returning ? "pt-3 md:pt-5" : "pt-5 md:pt-8"}`}
      >
        {returning && searchNeeds && (
          <SearchCard
            needs={searchNeeds}
            districts={districts}
            editHref={editHref}
            onEdit={chat.keepForForm}
            operation={chat.operation}
            onOperationChange={chat.chooseOperation}
            disabled={phase?.status === "working"}
            uncovered={searchNotes?.uncovered}
            ignored={searchNotes?.ignored}
          />
        )}
        {account && !current && <PhoneShortcuts alerts={alerts} />}
        {!returning && firstTurn && (
          <Greeting again={firstTurn.intent !== "describe"} />
        )}
        {!current && openingNeeds && (
          <NeedsOpening
            needs={openingNeeds}
            toSave={unsaved !== undefined}
            districts={districts}
            credits={credits}
            onOpenHomes={chat.openHomes}
            compact={returning}
          />
        )}
        {!current && !openingNeeds && (
          <EmptyOpening districts={districts} credits={credits} />
        )}
        {!returning &&
          chat.history.map((turn) => (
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
            returning={returning}
            onRetry={chat.retry}
            onOpenHomes={chat.openHomes}
            onUndo={chat.undo}
            onFillForm={chat.keepForForm}
            onSuggest={chat.sendSuggestion}
          />
        )}
        <div className="flex flex-wrap items-center gap-x-5">
          {current || openingNeeds ? (
            <Button
              type="button"
              kind="quiet"
              size="small"
              compact
              icon="restart"
              className="-ml-3"
              onClick={chat.startOver}
            >
              Empezar de nuevo
            </Button>
          ) : (
            <ButtonLink
              href={editHref}
              kind="quiet"
              size="small"
              compact
              icon="pencil"
              className="-ml-3"
              onClick={chat.keepForForm}
            >
              Llenar el formulario
            </ButtonLink>
          )}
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
        compact={returning}
        question={
          phase?.status === "question"
            ? { id: phase.interruptId, textId: answerLineId }
            : undefined
        }
      />
    </div>
  );
}
