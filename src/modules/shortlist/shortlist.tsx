"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Stored } from "@/lib/browser-storage";
import type { District } from "@/modules/districts/schema";
import type { ExchangeRate } from "@/modules/exchange-rate/schema";
import { formatMoney } from "@/modules/listings/fact-rows";
import type { SavedListing } from "@/modules/listings/schema";
import {
  parseStoredListings,
  readStoredListings,
} from "@/modules/listings/storage";
import type { Currency, Needs } from "@/modules/needs/schema";
import {
  parseStoredNeeds,
  readStoredText,
  type StoredNeeds,
} from "@/modules/needs/storage";
import { byImportance } from "./explain-match";
import { needLabels } from "./labels";
import { MatchItem } from "./match-item";
import { rankListings } from "./rank-listings";
import type { Explanation, Importance, Match, ShortlistResult } from "./schema";

const subscribeToNothing = () => () => {};

type Explain = (explanations: Explanation[]) => Promise<Importance[]>;
type Setup = {
  districts: District[];
  rate: ExchangeRate | null;
  explain: Explain;
};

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
  const [answer, setAnswer] = useState<{
    request: string;
    homes: Importance[];
  }>();
  useEffect(() => {
    let current = true;
    function keep(homes: Importance[]) {
      if (current) setAnswer({ request, homes });
    }
    explain(JSON.parse(request)).then(keep, () => keep([]));
    return () => {
      current = false;
    };
  }, [request, explain]);
  return answer?.request === request ? answer.homes : undefined;
}

function Matches({
  matches,
  currency,
  explain,
}: {
  matches: Match[];
  currency: Currency;
  explain: Explain;
}) {
  const importance = useImportance(matches, explain);
  return (
    <ol className="list-decimal divide-y divide-current/15 pl-6">
      {matches.map((match, position) => (
        <MatchItem
          key={position}
          match={{
            ...match,
            explanation: byImportance(
              match.explanation,
              importance?.find(({ rank }) => rank === position + 1),
            ),
          }}
          currency={currency}
          explaining={importance === undefined}
        />
      ))}
    </ol>
  );
}

function Result({
  result,
  currency,
  explain,
}: {
  result: ShortlistResult["result"];
  currency: Currency;
  explain: Explain;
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
          currency={currency}
          explain={explain}
        />
      );
  }
}

function Ranked({
  needs,
  listings,
  districts,
  rate,
  explain,
}: Setup & { needs: Needs; listings: Match["listing"][] }) {
  const shortlist = rankListings({ needs, listings, districts, rate });
  return (
    <div className="space-y-4">
      <RateNote rate={shortlist.rate} />
      <Result
        result={shortlist.result}
        currency={needs.budget.currency}
        explain={explain}
      />
    </div>
  );
}

function FromStored({
  needs,
  listings,
  ...setup
}: Setup & { needs: StoredNeeds; listings: Stored<Match["listing"][]> }) {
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
  if (needs === undefined || listings === undefined)
    return <p role="status">Cargando…</p>;
  return (
    <FromStored
      {...setup}
      needs={parseStoredNeeds(needs)}
      listings={parseStoredListings(listings)}
    />
  );
}

export function Shortlist({
  account,
  ...setup
}: Setup & { account?: { needs: StoredNeeds; listings: SavedListing[] } }) {
  if (!account) return <FromBrowser {...setup} />;
  return (
    <FromStored
      {...setup}
      needs={account.needs}
      listings={{ status: "saved", value: account.listings }}
    />
  );
}
