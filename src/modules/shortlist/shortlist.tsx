"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Stored } from "@/lib/browser-storage";
import type { District } from "@/modules/districts/schema";
import type { ExchangeRate } from "@/modules/exchange-rate/schema";
import type { SavedListing } from "@/modules/listings/schema";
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
import { MatchItem } from "./match-item";
import { NeedsMissing, NextStep } from "./needs-gate";
import { RateNote } from "./rate-note";
import { rankListings } from "./rank-listings";
import {
  maxMatches,
  type Explanation,
  type Importance,
  type Match,
  type RankedListing,
  type SharedHome,
  type ShortlistResult,
} from "./schema";

const subscribeToNothing = () => () => {};

type Explain = (explanations: Explanation[]) => Promise<Importance[]>;
type Setup = {
  districts: District[];
  rate: ExchangeRate | null;
  explain: Explain;
  adjuster: Adjuster;
  shared?: SharedHome[];
};
type SaveNeeds = (needs: Needs) => Promise<void>;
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
    <ol className="list-decimal divide-y divide-current/15 pl-6">
      {matches.map((match, position) => (
        <MatchItem
          key={match.listing.id}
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
}: {
  result: ShortlistResult["result"];
  previous: Match[] | undefined;
  currency: Currency;
  explain: Explain;
  answers: Answers;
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
          <div role="status">
            <p className="font-semibold">Ningún aviso encaja.</p>
            <p>
              Lo que más descartó: {needLabels[result.need]} ({result.excluded}{" "}
              de {result.total}).
            </p>
          </div>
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

function matchesOf({ result }: ShortlistResult): Match[] {
  return result.status === "ranked" ? result.matches : [];
}

function whyDropped(
  match: Match,
  setup: Parameters<typeof rankListings>[0],
): string {
  const { result } = rankListings({ ...setup, listings: [match.listing] });
  return result.status === "nothing_fits"
    ? `${homeName(match)}: no cumple ${needLabels[result.need]}`
    : `${homeName(match)}: quedó fuera de las primeras ${maxMatches}`;
}

function Ranked({
  needs: saved,
  saveNeeds,
  listings,
  shared = [],
  districts,
  rate,
  explain,
  adjuster,
  answers,
}: Setup & {
  needs: Needs;
  saveNeeds: SaveNeeds;
  listings: SavedListing[];
  answers: Answers;
}) {
  const [needs, setNeeds] = useState(saved);
  const [last, setLast] = useState<{ before: Needs; notes: string[] }>();
  const latest = useRef(needs);
  const candidates = [...listings, ...shared];
  const setup = { needs, listings: candidates, districts, rate };
  const shortlist = rankListings(setup);
  const matches = matchesOf(shortlist);
  const changed = last ? changedNeeds(last.before, needs, districts) : [];
  const previous =
    last && changed.length > 0
      ? matchesOf(rankListings({ ...setup, needs: last.before }))
      : undefined;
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
    const next = applyRequest(before, request, districts, adjuster.stepShare);
    if (changedNeeds(before, next.needs, districts).length > 0)
      await saveNeeds(next.needs);
    latest.current = next.needs;
    setNeeds(next.needs);
    setLast({ before, notes: next.notes });
  }

  async function undo(before: Needs) {
    await saveNeeds(before);
    latest.current = before;
    setNeeds(before);
    setLast(undefined);
  }

  return (
    <div className="space-y-4">
      {candidates.length > 0 && (
        <AdjustForm adjuster={adjuster} apply={apply} />
      )}
      {last && (
        <AdjustmentSummary
          changed={changed}
          notes={last.notes}
          dropped={dropped.map((home) => whyDropped(home, setup))}
          sameOrder={sameOrder}
          undo={() => undo(last.before)}
        />
      )}
      <RateNote rate={shortlist.rate} />
      <Result
        result={shortlist.result}
        previous={previous}
        currency={needs.budget.currency}
        explain={explain}
        answers={answers}
      />
      {listings.length > 0 && (
        <Link href="/comparar" className="block py-2 text-center underline">
          Comparar avisos
        </Link>
      )}
      {listings.length === 0 && shared.length > 0 && (
        <Link href="/avisos" className="block py-2 text-center underline">
          Agregar un aviso
        </Link>
      )}
    </div>
  );
}

function FromStored({
  needs,
  listings,
  ...setup
}: Setup & {
  needs: StoredNeeds;
  saveNeeds: SaveNeeds;
  listings: Stored<SavedListing[]>;
  answers: Answers;
}) {
  if (needs.status !== "saved") return <NeedsMissing status={needs.status} />;
  if (listings.status === "unreadable")
    return <p role="alert">No pudimos leer los avisos de este navegador.</p>;
  return (
    <Ranked
      {...setup}
      needs={needs.needs}
      listings={listings.status === "saved" ? listings.value : []}
    />
  );
}

function FromBrowser(setup: Setup) {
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
    return <p role="status">Cargando…</p>;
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

type Account = {
  needs: StoredNeeds;
  saveNeeds: SaveNeeds;
  listings: SavedListing[];
  visits: Visits;
  saveVisit: (answer: VisitAnswer) => Promise<void>;
};

export function Shortlist({
  account,
  ...setup
}: Setup & { account?: Account }) {
  if (!account) return <FromBrowser {...setup} />;
  return (
    <FromStored
      {...setup}
      needs={account.needs}
      saveNeeds={account.saveNeeds}
      listings={{ status: "saved", value: account.listings }}
      answers={{
        saved: account.visits,
        save: (listingId, visit) => account.saveVisit({ listingId, ...visit }),
      }}
    />
  );
}
