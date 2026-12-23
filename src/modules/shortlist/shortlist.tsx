"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Stored } from "@/lib/browser-storage";
import type { District } from "@/modules/districts/schema";
import type { ExchangeRate } from "@/modules/exchange-rate/schema";
import { formatMoney } from "@/modules/listings/fact-rows";
import type { Listing, SavedListing } from "@/modules/listings/schema";
import {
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
import { rankListings } from "./rank-listings";
import {
  maxMatches,
  type Explanation,
  type Importance,
  type Match,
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

function NextStep({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="bg-foreground text-background block rounded px-4 py-3 text-center font-semibold"
    >
      {label}
    </Link>
  );
}

function RateNote({ rate }: { rate: ShortlistResult["rate"] }) {
  if (rate === "not_needed") return null;
  if (rate === "unavailable")
    return (
      <p role="alert">
        No hay tipo de cambio. No convertimos los precios en otra moneda.
      </p>
    );
  const price = formatMoney({ amount: rate.solesPerDollar, currency: "PEN" });
  const date = new Date(rate.date).toLocaleDateString("es-PE", {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  return (
    <p className="text-sm">
      US$ 1 = {price} (BCRP, {date})
    </p>
  );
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

function Question({ id, answers }: { id?: string; answers: Answers }) {
  if (id === undefined) return null;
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
          question={<Question id={match.listing.id} answers={answers} />}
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
  const setup = { needs, listings, districts, rate };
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
      {listings.length > 0 && <AdjustForm adjuster={adjuster} apply={apply} />}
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
  if (needs.status !== "saved")
    return (
      <div className="space-y-4">
        {needs.status === "empty" ? (
          <p>Primero, dinos qué necesitas.</p>
        ) : (
          <p role="alert">No pudimos leer tus necesidades.</p>
        )}
        <NextStep href="/necesidades" label="Indicar lo que necesito" />
      </div>
    );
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

function numbered(stored: Stored<Listing[]>): Stored<SavedListing[]> {
  if (stored.status !== "saved") return stored;
  const value = stored.value.map((listing, position) => ({
    ...listing,
    id: String(position),
  }));
  return { status: "saved", value };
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
      listings={numbered(parseStoredListings(listings))}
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
