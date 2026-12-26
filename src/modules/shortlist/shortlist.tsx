"use client";

import { Button } from "@/components/button";
import { TextLink } from "@/components/link";
import { ErrorNotice, WaitNotice } from "@/components/notice";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Stored } from "@/lib/browser-storage";
import { creditCount, refinementCount } from "@/modules/credits/labels";
import { resultPrice, type Credits } from "@/modules/credits/schema";
import type { District } from "@/modules/districts/schema";
import type { ExchangeRate } from "@/modules/exchange-rate/schema";
import type { SavedListing } from "@/modules/listings/schema";
import {
  homesNotLoaded,
  homesNotLoadedUncharged,
} from "@/modules/shared-listings/labels";
import {
  numberedListings,
  parseStoredListings,
  readStoredListings,
} from "@/modules/listings/storage";
import type { Currency, Needs } from "@/modules/needs/schema";
import {
  parseStoredNeeds,
  readStoredText,
  storeNeeds,
  type StoredNeeds,
} from "@/modules/needs/storage";
import type { Visit, VisitAnswer, Visits } from "@/modules/visits/schema";
import {
  readStoredVisits,
  storeVisit,
  visitsIn,
} from "@/modules/visits/storage";
import { VisitQuestion } from "@/modules/visits/visit-question";
import { AdjustForm } from "./adjust-form";
import type { AdjustRequest, Adjuster } from "./adjust-request";
import { AdjustmentSummary } from "./adjustment-summary";
import { applyRequest } from "./apply-request";
import { changedNeeds, homeName, movement } from "./compare-shortlists";
import { byImportance } from "./explain-match";
import { needLabels } from "./labels";
import { LoadingHomes } from "./loading-homes";
import { MatchItem } from "./match-item";
import { NeedsMissing, NextStep } from "./needs-gate";
import { Offer, type OpenShortlist } from "./offer";
import { RateNote } from "./rate-note";
import {
  nothingLeftOut,
  rankListings,
  type SharedSelection,
} from "./rank-listings";
import { mostExcluding } from "./result-text";
import {
  maxMatches,
  type Explanation,
  type Importance,
  type Match,
  type RankedListing,
  type ShortlistResult,
} from "./schema";

const subscribeToNothing = () => () => {};

type Explain = (explanations: Explanation[]) => Promise<Importance[]>;
type Setup = {
  districts: District[];
  rate: ExchangeRate | null;
  explain: Explain;
  adjuster: Adjuster;
};
type SaveNeeds = (needs: Needs) => Promise<void>;
type SelectShared = (
  needs: Needs,
) => Promise<SharedSelection & { extractoUnavailable: boolean }>;
type Answers = {
  saved: Visits;
  save: (listingId: string, visit: Visit) => Promise<void>;
};

async function keepNeedsInBrowser(needs: Needs) {
  if (!storeNeeds(needs)) throw new Error("The browser does not allow saving");
}

async function keepInBrowser(listingId: string, visit: Visit) {
  if (!storeVisit(listingId, visit))
    throw new Error("The browser does not allow saving");
}

function useImportance(
  matches: Match[],
  explain: Explain,
): Importance[] | undefined {
  const request = JSON.stringify(matches.map(({ explanation }) => explanation));
  // A saved answer refreshes the page, which hands over a new function: don't ask the AI again.
  const [ask] = useState(() => explain);
  const [answer, setAnswer] = useState<{
    request: string;
    homes: Importance[];
  }>();
  useEffect(() => {
    let current = true;
    function keep(homes: Importance[]) {
      if (current) setAnswer({ request, homes });
    }
    ask(JSON.parse(request)).then(keep, () => keep([]));
    return () => {
      current = false;
    };
  }, [request, ask]);
  return answer?.request === request ? answer.homes : undefined;
}

function Question({
  listing: { id, sharedBy },
  answers,
}: {
  listing: RankedListing;
  answers: Answers;
}) {
  if (id === undefined || sharedBy !== undefined) return null;
  return (
    <VisitQuestion
      saved={answers.saved[id]}
      save={(visit) => answers.save(id, visit)}
    />
  );
}

function Matches({
  matches,
  previous,
  currency,
  explain,
  answers,
}: {
  matches: Match[];
  previous: Match[] | undefined;
  currency: Currency;
  explain: Explain;
  answers: Answers;
}) {
  const importance = useImportance(matches, explain);
  return (
    <ol className="space-y-2.5 md:space-y-3">
      {matches.map((match, position) => (
        <MatchItem
          key={match.listing.id}
          number={position + 1}
          question={<Question listing={match.listing} answers={answers} />}
          match={{
            ...match,
            explanation: byImportance(
              match.explanation,
              importance?.find(({ rank }) => rank === position + 1),
            ),
          }}
          currency={currency}
          explaining={importance === undefined}
          moved={previous && movement(previous, match, position)}
        />
      ))}
    </ol>
  );
}

function Result({
  result,
  previous,
  currency,
  explain,
  answers,
  charges,
}: {
  result: ShortlistResult["result"];
  previous: Match[] | undefined;
  currency: Currency;
  explain: Explain;
  answers: Answers;
  charges: boolean;
}) {
  switch (result.status) {
    case "no_listings":
      return (
        <>
          <p>Aún no tienes avisos.</p>
          <NextStep href="/avisos" label="Agregar un aviso" />
        </>
      );
    case "nothing_fits":
      return (
        <>
          <WaitNotice role="status">
            <p>Ningún aviso encaja.</p>
            <p>{mostExcluding(result)}</p>
            {charges && <p>Si nada encaja, no pagas.</p>}
          </WaitNotice>
          <NextStep href="/necesidades" label="Cambiar mis necesidades" />
        </>
      );
    case "ranked":
      return (
        <Matches
          matches={result.matches}
          previous={previous}
          currency={currency}
          explain={explain}
          answers={answers}
        />
      );
  }
}

function matchesOf(shortlist: ShortlistResult | undefined): Match[] {
  return shortlist?.result.status === "ranked" ? shortlist.result.matches : [];
}

function adjustingCost({ freeRefinements }: Credits): string {
  return freeRefinements > 0
    ? `${freeRefinements === 1 ? "Te queda" : "Te quedan"} ${refinementCount(freeRefinements)} gratis.`
    : `Tras ajustar, ver el resultado cuesta ${creditCount(resultPrice)}.`;
}

function whyDropped(
  match: Match,
  setup: Omit<Parameters<typeof rankListings>[0], "listings">,
): string {
  const { result } = rankListings({ ...setup, listings: [match.listing] });
  return result.status === "nothing_fits"
    ? `${homeName(match)}: no cumple ${needLabels[result.need]}`
    : `${homeName(match)}: quedó fuera de las primeras ${maxMatches}`;
}

function Ranked({
  needs: saved,
  saveNeeds,
  shortlistFor,
  hasOwnListings,
  homesMissingFor,
  payment,
  districts,
  rate,
  explain,
  adjuster,
  answers,
}: Setup & {
  needs: Needs;
  saveNeeds: SaveNeeds;
  shortlistFor: (needs: Needs) => ShortlistResult | undefined;
  hasOwnListings: boolean;
  homesMissingFor: (needs: Needs) => boolean | undefined;
  payment?: Payment;
  answers: Answers;
}) {
  const [needs, setNeeds] = useState(saved);
  const [last, setLast] = useState<{
    before: Needs;
    matches: Match[];
    notes: string[];
  }>();
  const [uncharged, setUncharged] = useState(false);
  const latest = useRef(needs);
  const shortlist = shortlistFor(needs);
  const matches = matchesOf(shortlist);
  const shown = useRef(matches);
  useEffect(() => {
    shown.current = matches;
  });
  const hasHomes =
    shortlist !== undefined && shortlist.result.status !== "no_listings";
  const changed = last ? changedNeeds(last.before, needs, districts) : [];
  const previous = shortlist && changed.length > 0 ? last?.matches : undefined;
  const dropped = (previous ?? []).filter(
    (home) => !matches.some(({ listing }) => listing.id === home.listing.id),
  );
  const sameOrder =
    previous !== undefined &&
    previous.length > 0 &&
    previous.length === matches.length &&
    previous.every(
      ({ listing }, position) => matches[position]?.listing.id === listing.id,
    );

  async function apply(request: AdjustRequest) {
    // The renter may have undone a change while this request was being read.
    const before = latest.current;
    const matches = shown.current;
    const next = applyRequest(before, request, districts, adjuster.stepShare);
    if (changedNeeds(before, next.needs, districts).length > 0)
      await saveNeeds(next.needs);
    setUncharged(false);
    latest.current = next.needs;
    setNeeds(next.needs);
    setLast({ before, matches, notes: next.notes });
  }

  async function undo(before: Needs) {
    await saveNeeds(before);
    setUncharged(false);
    latest.current = before;
    setNeeds(before);
    setLast(undefined);
  }

  return (
    <div className="space-y-3.5">
      {(uncharged || homesMissingFor(needs)) && (
        <ErrorNotice>
          {uncharged ? homesNotLoadedUncharged : homesNotLoaded}
        </ErrorNotice>
      )}
      {hasHomes && (
        <AdjustForm
          adjuster={adjuster}
          cost={payment && adjustingCost(payment.credits)}
          apply={apply}
        />
      )}
      {last && (
        <AdjustmentSummary
          changed={changed}
          notes={last.notes}
          dropped={dropped.map((home) =>
            whyDropped(home, { needs, districts, rate }),
          )}
          sameOrder={sameOrder}
          undo={() => undo(last.before)}
        />
      )}
      {payment && !shortlist && (
        <Offer {...payment} onHomesMissing={setUncharged} />
      )}
      {shortlist && (
        <>
          {shortlist.rate === "unavailable" && (
            <RateNote rate={shortlist.rate} />
          )}
          <Result
            result={shortlist.result}
            previous={previous}
            currency={needs.budget.currency}
            explain={explain}
            answers={answers}
            charges={payment !== undefined}
          />
          {shortlist.rate !== "unavailable" && (
            <RateNote rate={shortlist.rate} />
          )}
        </>
      )}
      {(hasOwnListings || hasHomes) && (
        <div className="max-md:-mb-5 max-md:-mt-1 md:contents">
          {hasOwnListings ? (
            <TextLink href="/comparar" layout="centered">
              Comparar avisos
            </TextLink>
          ) : (
            <TextLink href="/avisos" layout="centered">
              Agregar un aviso
            </TextLink>
          )}
        </div>
      )}
    </div>
  );
}

type ServerSelection = Awaited<ReturnType<SelectShared>>;

const noShared: ServerSelection = {
  homes: [],
  leftOut: nothingLeftOut,
  extractoUnavailable: false,
};

function useSharedSelections(first: Needs, select: SelectShared | undefined) {
  // A new function on refresh must not ask the server again.
  const [ask] = useState(() => select);
  const [initial] = useState(first);
  const [selections, setSelections] = useState<Record<string, ServerSelection>>(
    {},
  );
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  function keep(needs: Needs, selection: ServerSelection) {
    setSelections((known) => ({
      ...known,
      [JSON.stringify(needs)]: selection,
    }));
  }

  useEffect(() => {
    ask?.(initial).then(
      (selection) => keep(initial, selection),
      () => setFailed(true),
    );
  }, [ask, initial, attempt]);

  return {
    load: async (needs: Needs) => {
      if (ask) keep(needs, await ask(needs));
    },
    failed,
    retry: () => {
      setFailed(false);
      setAttempt((tried) => tried + 1);
    },
    selectionFor: (needs: Needs) =>
      ask ? selections[JSON.stringify(needs)] : noShared,
  };
}

/** Ranks in the browser, so the visitor's own listings never leave it. */
function RankedHere({
  needs,
  saveNeeds,
  own,
  selectShared,
  ...setup
}: Setup & {
  needs: Needs;
  saveNeeds: SaveNeeds;
  own: SavedListing[];
  selectShared: SelectShared | undefined;
  answers: Answers;
}) {
  const shared = useSharedSelections(needs, selectShared);
  if (shared.failed)
    return (
      <div className="space-y-2.5">
        <ErrorNotice>No pudimos cargar tus opciones.</ErrorNotice>
        <Button type="button" onClick={shared.retry}>
          Reintentar
        </Button>
      </div>
    );
  if (!shared.selectionFor(needs)) return <LoadingHomes />;
  const { districts, rate } = setup;
  return (
    <Ranked
      {...setup}
      needs={needs}
      saveNeeds={async (next) => {
        await shared.load(next);
        await saveNeeds(next);
      }}
      shortlistFor={(needs) => {
        const selection = shared.selectionFor(needs);
        return (
          selection &&
          rankListings(
            {
              needs,
              listings: [...own, ...selection.homes],
              districts,
              rate,
            },
            selection.leftOut,
          )
        );
      }}
      hasOwnListings={own.length > 0}
      homesMissingFor={(needs) =>
        shared.selectionFor(needs)?.extractoUnavailable
      }
    />
  );
}

function FromStored({
  needs,
  listings: stored,
  ...setup
}: Setup & {
  needs: StoredNeeds;
  saveNeeds: SaveNeeds;
  listings: Stored<SavedListing[]>;
  selectShared: SelectShared | undefined;
  answers: Answers;
}) {
  if (needs.status !== "saved") return <NeedsMissing status={needs.status} />;
  if (stored.status === "unreadable")
    return (
      <ErrorNotice>No pudimos leer los avisos de este navegador.</ErrorNotice>
    );
  const own = stored.status === "saved" ? stored.value : [];
  return <RankedHere {...setup} needs={needs.needs} own={own} />;
}

function FromBrowser(
  setup: Setup & { selectShared: SelectShared | undefined },
) {
  const needs = useSyncExternalStore(
    subscribeToNothing,
    readStoredText,
    () => undefined,
  );
  const listings = useSyncExternalStore(
    subscribeToNothing,
    readStoredListings,
    () => undefined,
  );
  const visits = useSyncExternalStore(
    subscribeToNothing,
    readStoredVisits,
    () => undefined,
  );
  if (needs === undefined || listings === undefined || visits === undefined)
    return <LoadingHomes />;
  return (
    <FromStored
      {...setup}
      needs={parseStoredNeeds(needs)}
      saveNeeds={keepNeedsInBrowser}
      listings={numberedListings(parseStoredListings(listings))}
      answers={{ saved: visitsIn(visits), save: keepInBrowser }}
    />
  );
}

type Payment = { credits: Credits; open: OpenShortlist };
type Account = Payment & {
  needs: StoredNeeds;
  saveNeeds: SaveNeeds;
  hasOwnListings: boolean;
  shortlist: ShortlistResult | undefined;
  extractoUnavailable: boolean;
  visits: Visits;
  saveVisit: (answer: VisitAnswer) => Promise<void>;
};

export function Shortlist({
  account,
  selectShared,
  ...setup
}: Setup & { account?: Account; selectShared?: SelectShared }) {
  if (!account) return <FromBrowser {...setup} selectShared={selectShared} />;
  const { needs, credits, open } = account;
  if (needs.status !== "saved") return <NeedsMissing status={needs.status} />;
  return (
    <Ranked
      {...setup}
      needs={needs.needs}
      saveNeeds={account.saveNeeds}
      shortlistFor={() => account.shortlist}
      hasOwnListings={account.hasOwnListings}
      homesMissingFor={() => account.extractoUnavailable}
      payment={{ credits, open }}
      answers={{
        saved: account.visits,
        save: (listingId, visit) => account.saveVisit({ listingId, ...visit }),
      }}
    />
  );
}
