"use client";

import { useState, type ReactNode } from "react";
import {
  BusyDiamond,
  Button,
  buttonClass,
  ButtonLink,
} from "@/components/button";
import { Card } from "@/components/card";
import { Hint } from "@/components/field";
import { Icon } from "@/components/icon";
import { ErrorNotice, WaitNotice } from "@/components/notice";
import type { District } from "@/modules/districts/schema";
import { notOnSale } from "@/modules/credits/buy-credits";
import {
  costText,
  creditCount,
  failed,
  noCredits,
  refusals,
} from "@/modules/credits/labels";
import { resultPrice, type Refusal } from "@/modules/credits/schema";
import { creditsPath } from "@/modules/purchases/schema";
import {
  homesNotLoaded,
  homesNotLoadedUncharged,
} from "@/modules/shared-listings/labels";
import { AdjustmentSummary } from "@/modules/shortlist/adjustment-summary";
import type { ShortlistComparison } from "@/modules/shortlist/compare-shortlists";
import type { Explain } from "@/modules/shortlist/matches";
import { operationOf } from "@/modules/needs/schema";
import { RateNote } from "@/modules/shortlist/rate-note";
import { mostExcluding } from "@/modules/shortlist/result-text";
import { SaleResult } from "@/modules/shortlist/sale-result";
import {
  readStoredVisits,
  storeVisit,
  visitsIn,
} from "@/modules/visits/storage";
import type { Visit, VisitAnswer, Visits } from "@/modules/visits/schema";
import { Bubble, EncajaMessage, VisitorMessage } from "./bubble";
import type { ChatCredits } from "./contract";
import { CostHint, lacksCredit, nothingPaid, showOptionsLabel } from "./cost";
import { HomesAnswer } from "./homes-answer";
import { incompleteMessage } from "./missing-needs";
import { NeedGroups, Understood } from "./understood";
import {
  isSaleSelection,
  isStopped,
  nothingChanged,
  selectionLine,
  sessionEnded,
  someFit,
  workingLine,
  type ActiveTurn,
  type RentalSelection,
  type SelectionState,
  type TurnSummary,
} from "./use-chat";

export type AccountTurn = {
  visits: Visits;
  saveVisit: (answer: VisitAnswer) => Promise<void>;
  signIn?: ReactNode;
};

type FormWay = { formHref: string; onFillForm: () => void };

export const answerLineId = "chat-answer";

export function CollapsedTurn({ turn }: { turn: TurnSummary }) {
  return (
    <>
      {turn.text && <VisitorMessage text={turn.text} />}
      {turn.asked && (
        <>
          <EncajaMessage>
            <Bubble tone="past">{turn.asked.question}</Bubble>
          </EncajaMessage>
          <VisitorMessage text={turn.asked.answer} />
        </>
      )}
      <EncajaMessage continues={!turn.text && !turn.asked}>
        <Bubble tone="past">{turn.line}</Bubble>
      </EncajaMessage>
    </>
  );
}

function owesCredit(reason: Refusal): boolean {
  return reason === "needs_credit" || reason === "no_credits";
}

function answerLine(
  { phase, understood }: ActiveTurn,
  districts: District[],
): { text: string | undefined; asks?: boolean } | undefined {
  switch (phase.status) {
    case "working":
      return { text: workingLine(phase.stage) };
    case "question":
      return { text: phase.question, asks: true };
    case "incomplete":
      return {
        text: incompleteMessage(
          phase.missing,
          operationOf(understood?.draft ?? {}),
        ),
        asks: true,
      };
    case "unchanged":
      return { text: nothingChanged };
    case "selection":
      return { text: selectionLine(phase.selection, districts) };
    case "refused":
      return { text: owesCredit(phase.reason) ? someFit : undefined };
    default:
      return undefined;
  }
}

function RetryButton({ onRetry }: { onRetry: () => void }) {
  return (
    <Button
      type="button"
      kind="secondary"
      size="small"
      compact
      icon="restart"
      className="self-start"
      onClick={onRetry}
    >
      Reintentar
    </Button>
  );
}

function FormLink({
  formHref,
  onFillForm,
  flush = false,
}: FormWay & { flush?: boolean }) {
  return (
    <ButtonLink
      href={formHref}
      kind="quiet"
      size="small"
      compact
      icon="pencil"
      className={`self-start ${flush ? "-ml-3" : ""}`}
      onClick={onFillForm}
    >
      Llenar el formulario
    </ButtonLink>
  );
}

function NoticeBox({
  tone,
  flat,
  role,
  id,
  ariaLabel,
  className = "",
  children,
}: {
  tone: "wait" | "error";
  flat: boolean;
  role: "alert" | "status";
  id?: string;
  ariaLabel?: string;
  className?: string;
  children: ReactNode;
}) {
  if (!flat)
    return (
      <Bubble
        as="div"
        tone={tone}
        role={role}
        id={id}
        aria-label={ariaLabel}
        className={className}
      >
        {children}
      </Bubble>
    );
  if (tone === "error")
    return (
      <ErrorNotice id={id} aria-label={ariaLabel}>
        {children}
      </ErrorNotice>
    );
  return (
    <WaitNotice
      role={role}
      id={id}
      aria-label={ariaLabel}
      className={className}
    >
      {children}
    </WaitNotice>
  );
}

function Refused({
  reason,
  credits,
  flat,
  onRetry,
  onOpenHomes,
}: {
  reason: Refusal;
  credits: ChatCredits;
  flat: boolean;
  onRetry: () => void;
  onOpenHomes: () => void;
}) {
  if (!owesCredit(reason))
    return (
      <>
        <NoticeBox tone="error" flat={flat} role="alert">
          {refusals[reason]}
        </NoticeBox>
        <RetryButton onRetry={onRetry} />
      </>
    );
  if (!lacksCredit(credits))
    return (
      <>
        <Button
          type="button"
          kind="secondary"
          compact
          className="self-start"
          onClick={onOpenHomes}
        >
          {showOptionsLabel(credits)}
        </Button>
        <CostHint credits={credits} firstList />
      </>
    );
  const { priceFrom, refinementsPerCredit } = credits;
  return (
    <>
      <NoticeBox tone="wait" flat={flat} role="status">
        {priceFrom === undefined
          ? `${noCredits} ${notOnSale}`
          : `Te falta ${creditCount(resultPrice)} para verlos.`}
      </NoticeBox>
      {priceFrom !== undefined && (
        <ButtonLink
          href={creditsPath()}
          kind="secondary"
          compact
          className="self-start"
        >
          Comprar créditos
        </ButtonLink>
      )}
      <Hint>
        {costText("Una lista cuesta", refinementsPerCredit)} {nothingPaid}
      </Hint>
    </>
  );
}

function failedText(
  stage: "read" | "search",
  turn: ActiveTurn,
  inAccount: boolean,
): string {
  if (stage === "search")
    return inAccount ? failed : "No se pudo. Inténtalo otra vez.";
  return turn.intent === "change"
    ? "No pudimos leerlo. Inténtalo otra vez."
    : "No pudimos leerlo.";
}

function Stopped({
  turn,
  account,
  flat,
  onRetry,
  ...formWay
}: {
  turn: ActiveTurn;
  account?: AccountTurn;
  flat: boolean;
  onRetry: () => void;
} & FormWay) {
  const { phase } = turn;
  switch (phase.status) {
    case "homes_unavailable":
      return (
        <>
          <NoticeBox tone="error" flat={flat} role="alert">
            {homesNotLoadedUncharged}
          </NoticeBox>
          <RetryButton onRetry={onRetry} />
        </>
      );
    case "signed_out":
      return (
        <>
          <NoticeBox tone="wait" flat={flat} role="alert">
            {sessionEnded} Vuelve a ingresar.
          </NoticeBox>
          {account?.signIn}
          <Button
            type="button"
            kind="quiet"
            size="small"
            compact
            icon="restart"
            className="-ml-3 self-start"
            onClick={onRetry}
          >
            Reintentar
          </Button>
        </>
      );
    case "failed":
      return (
        <>
          <NoticeBox tone="error" flat={flat} role="alert">
            {failedText(phase.stage, turn, account !== undefined)}
          </NoticeBox>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <RetryButton onRetry={onRetry} />
            <FormLink {...formWay} />
          </div>
        </>
      );
    case "limited":
      return (
        <>
          <NoticeBox tone="wait" flat={flat} role="alert">
            Hiciste muchos pedidos seguidos. Espera un momento e inténtalo otra
            vez.
          </NoticeBox>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <RetryButton onRetry={onRetry} />
            <FormLink {...formWay} />
          </div>
        </>
      );
    case "reload":
      return (
        <>
          <NoticeBox tone="wait" flat={flat} role="alert">
            Actualizamos encaja. Recarga la página: tu texto se conserva.
          </NoticeBox>
          <Button
            type="button"
            kind="secondary"
            compact
            className="self-start"
            onClick={() => window.location.reload()}
          >
            Recargar
          </Button>
        </>
      );
    default:
      return null;
  }
}

function SaveFailed({ flat }: { flat: boolean }) {
  return (
    <NoticeBox tone="error" flat={flat} role="alert">
      Tu navegador no permite guardar.
    </NoticeBox>
  );
}

function SelectionNotices({
  selection,
  flat,
}: {
  selection: RentalSelection;
  flat: boolean;
}) {
  const { shortlist } = selection;
  return (
    <>
      {selection.extractoUnavailable && (
        <NoticeBox tone="error" flat={flat} role="alert">
          {homesNotLoaded}
        </NoticeBox>
      )}
      {selection.saveFailed && <SaveFailed flat={flat} />}
      {selection.ownUnreadable && (
        <NoticeBox tone="error" flat={flat} role="alert">
          No pudimos leer los avisos de este navegador.
        </NoticeBox>
      )}
      {shortlist?.rate === "unavailable" && <RateNote rate={shortlist.rate} />}
      {shortlist?.result.status === "nothing_fits" &&
        !selection.needs.homeKind && (
          <NoticeBox tone="wait" flat={flat} role="status">
            {mostExcluding(shortlist.result)}
          </NoticeBox>
        )}
    </>
  );
}

function UnchangedNotes({ notes, flat }: { notes: string[]; flat: boolean }) {
  return (
    <NoticeBox tone="wait" flat={flat} role="status" ariaLabel="Qué cambió">
      {notes.length > 0 ? (
        notes.map((note) => <p key={note}>{note}</p>)
      ) : (
        <p>No entendimos qué cambiar. Prueba: «más barato» o «mínimo 70 m²».</p>
      )}
    </NoticeBox>
  );
}

type HomesProps = Omit<Parameters<typeof HomesAnswer>[0], "selection">;

function Selected({
  selection,
  flat,
  ...homes
}: { selection: SelectionState; flat: boolean } & HomesProps) {
  if (isSaleSelection(selection))
    return (
      <>
        {selection.saveFailed && <SaveFailed flat={flat} />}
        <SaleResult {...selection.sales} paid={homes.paid} />
      </>
    );
  return <HomesAnswer selection={selection} {...homes} />;
}

async function keepInBrowser(listingId: string, visit: Visit) {
  if (!storeVisit(listingId, visit))
    throw new Error("The browser does not allow saving");
}

function visitAnswers(account: AccountTurn | undefined) {
  if (!account)
    return { saved: visitsIn(readStoredVisits() ?? null), save: keepInBrowser };
  return {
    saved: account.visits,
    save: (listingId: string, visit: Visit) =>
      account.saveVisit({ listingId, ...visit }),
  };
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
    <details className="group/all open:w-full">
      <summary
        className={buttonClass({
          kind: "quiet",
          size: "small",
          compact: true,
          className:
            "list-none [&::-webkit-details-marker]:hidden group-open/all:[&_svg]:rotate-180",
        })}
      >
        Ver todo lo que pediste
        <Icon name="chevron-down" />
      </summary>
      <div className="mt-2 space-y-2 border-t border-line pt-2.5">
        <NeedGroups needs={draft} districts={districts} />
      </div>
    </details>
  );
}

function WhatChanged({
  understood,
  comparison,
  notes,
  districts,
  editHref,
  onUndo,
}: {
  understood: ActiveTurn["understood"];
  comparison?: ShortlistComparison;
  notes: string[];
  districts: District[];
  editHref: string;
  onUndo: () => Promise<void>;
}) {
  if (comparison)
    return (
      <AdjustmentSummary
        changed={comparison.changed}
        notes={notes}
        dropped={comparison.dropped}
        sameOrder={comparison.sameOrder}
        undo={onUndo}
        details={
          understood && (
            <AllNeedsDetails draft={understood.draft} districts={districts} />
          )
        }
      />
    );
  if (!understood) return null;
  return (
    <Understood
      understood={understood}
      districts={districts}
      editHref={editHref}
    />
  );
}

function ChangedCard({
  comparison,
  notes,
  undo,
}: {
  comparison: ShortlistComparison;
  notes: string[];
  undo: () => Promise<void>;
}) {
  const [failed, setFailed] = useState(false);

  async function revert() {
    setFailed(false);
    try {
      await undo();
    } catch (cause) {
      console.warn("The adjustment cannot be undone", cause);
      setFailed(true);
    }
  }

  if (comparison.changed.length === 0)
    return (
      <WaitNotice role="status" aria-label="Qué cambió">
        {notes.map((note) => (
          <p key={note}>{note}</p>
        ))}
        <p>
          {notes.length > 0
            ? "No cambiamos nada."
            : "No entendimos qué cambiar. Prueba: «más barato» o «mínimo 70 m²»."}
        </p>
      </WaitNotice>
    );

  return (
    <Card
      as="section"
      aria-label="Qué cambió"
      role="status"
      className="flow-root py-3! md:px-4!"
    >
      <Button
        type="button"
        kind="quiet"
        size="small"
        compact
        className="float-right ml-3 px-1!"
        onClick={revert}
      >
        Deshacer
      </Button>
      <div className="space-y-1 py-2">
        {notes.map((note) => (
          <p key={note}>{note}</p>
        ))}
        {comparison.changed.map(({ label, before, after }) => (
          <p key={label}>
            {label}: {before} → <strong>{after}</strong>
          </p>
        ))}
        {comparison.sameOrder && (
          <p>Tus opciones quedaron en el mismo orden.</p>
        )}
        {comparison.dropped.length > 0 && (
          <p className="text-muted">
            Salieron de la lista: {comparison.dropped.join("; ")}.
          </p>
        )}
        {failed && <ErrorNotice>No pudimos deshacer el cambio.</ErrorNotice>}
      </div>
    </Card>
  );
}

export function Turn({
  turn,
  fallbackSelection,
  hasSavedNeeds,
  districts,
  explain,
  account,
  credits,
  returning = false,
  onRetry,
  onOpenHomes,
  onUndo,
  onFillForm,
  onSuggest,
}: {
  turn: ActiveTurn;
  fallbackSelection?: SelectionState;
  hasSavedNeeds: boolean;
  districts: District[];
  explain: Explain;
  account?: AccountTurn;
  credits?: ChatCredits;
  returning?: boolean;
  onRetry: () => void;
  onOpenHomes: () => void;
  onUndo: () => Promise<void>;
  onFillForm: () => void;
  onSuggest?: (text: string) => void;
}) {
  const { phase, understood, asked } = turn;
  const answers = visitAnswers(account);
  const line = answerLine(turn, districts);
  const formHref = hasSavedNeeds ? "/necesidades?editar=1" : "/necesidades";
  const formWay = { formHref, onFillForm };
  const settled =
    phase.status === "selection" || phase.status === "refused"
      ? phase
      : undefined;
  const reading =
    phase.status === "incomplete" ||
    (phase.status === "working" && turn.intent !== "change")
      ? understood
      : undefined;
  const hasRankedRentals =
    phase.status === "selection" &&
    !isSaleSelection(phase.selection) &&
    phase.selection.shortlist?.result.status === "ranked";
  const scrollTo = hasRankedRentals ? "start" : "nearest";
  const showsEarlierHomes =
    turn.intent === "change" &&
    (phase.status === "question" ||
      phase.status === "unchanged" ||
      isStopped(phase));
  const headingInHomes = returning && hasRankedRentals ? line?.text : undefined;

  const response = (
    <>
      {!returning && reading && (
        <div className="w-full max-w-[520px]">
          <Understood
            understood={reading}
            districts={districts}
            editHref={formHref}
            onEdit={onFillForm}
          />
        </div>
      )}
      {settled &&
        (returning ? (
          settled.comparison && (
            <ChangedCard
              comparison={settled.comparison}
              notes={settled.notes}
              undo={onUndo}
            />
          )
        ) : (
          <div className="w-full max-w-[520px] empty:hidden">
            <WhatChanged
              understood={understood}
              comparison={settled.comparison}
              notes={settled.notes}
              districts={districts}
              editHref="/necesidades?editar=1"
              onUndo={onUndo}
            />
          </div>
        ))}
      {line?.text &&
        !headingInHomes &&
        (returning ? (
          line.asks ? (
            <WaitNotice key="line" id={answerLineId} role="status">
              {line.text}
            </WaitNotice>
          ) : (
            <p
              key="line"
              id={answerLineId}
              role="status"
              className={`font-semibold ${phase.status === "working" ? "flex items-center gap-2.5" : ""}`}
            >
              {phase.status === "working" && <BusyDiamond />}
              {line.text}
            </p>
          )
        ) : (
          <Bubble
            key="line"
            id={answerLineId}
            role="status"
            tone={line.asks ? "wait" : "plain"}
            className={`font-semibold ${phase.status === "working" ? "flex items-center gap-2.5" : ""}`}
          >
            {phase.status === "working" && <BusyDiamond />}
            {line.text}
          </Bubble>
        ))}
      {phase.status === "working" && phase.slow && (
        <NoticeBox tone="wait" flat={returning} role="status">
          <p>Está tardando más de lo normal.</p>
          <ButtonLink
            href={formHref}
            kind="quiet"
            size="small"
            compact
            icon="pencil"
            className="-ml-3 text-on-wait! not-disabled:hover:bg-on-wait/12! not-disabled:active:bg-on-wait/20!"
            onClick={onFillForm}
          >
            Llenar el formulario
          </ButtonLink>
        </NoticeBox>
      )}
      {phase.status === "incomplete" && <FormLink {...formWay} flush />}
      {phase.status === "unchanged" && (
        <UnchangedNotes notes={phase.notes} flat={returning} />
      )}
      {phase.status === "refused" && credits && (
        <Refused
          reason={phase.reason}
          credits={credits}
          flat={returning}
          onRetry={onRetry}
          onOpenHomes={onOpenHomes}
        />
      )}
      <Stopped
        turn={turn}
        account={account}
        flat={returning}
        onRetry={onRetry}
        {...formWay}
      />
      {phase.status === "selection" && (
        <>
          {!isSaleSelection(phase.selection) && (
            <SelectionNotices selection={phase.selection} flat={returning} />
          )}
          <Selected
            selection={phase.selection}
            flat={returning}
            districts={districts}
            previous={phase.comparison?.previous}
            explain={explain}
            answers={answers}
            onSuggest={onSuggest}
            paid={account !== undefined}
            heading={headingInHomes}
            headingId={headingInHomes ? answerLineId : undefined}
          />
        </>
      )}
      {showsEarlierHomes && fallbackSelection && (
        <Selected
          selection={fallbackSelection}
          flat={returning}
          districts={districts}
          explain={explain}
          answers={answers}
          onSuggest={onSuggest}
          paid={account !== undefined}
        />
      )}
    </>
  );

  return (
    <>
      {turn.text && (
        <VisitorMessage
          text={turn.text}
          scrollTo={asked ? undefined : scrollTo}
        />
      )}
      {asked && (
        <>
          {returning ? (
            <WaitNotice role="status">{asked.question}</WaitNotice>
          ) : (
            <EncajaMessage>
              <Bubble tone="past">{asked.question}</Bubble>
            </EncajaMessage>
          )}
          <VisitorMessage text={asked.answer} scrollTo={scrollTo} />
        </>
      )}
      {returning ? (
        response
      ) : (
        <EncajaMessage continues={!turn.text && !asked}>
          {response}
        </EncajaMessage>
      )}
    </>
  );
}
