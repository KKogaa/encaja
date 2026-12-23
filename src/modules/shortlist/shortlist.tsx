"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import type { Stored } from "@/lib/browser-storage";
import type { District } from "@/modules/districts/schema";
import type { ExchangeRate } from "@/modules/exchange-rate/schema";
import { formatMoney } from "@/modules/listings/fact-rows";
import { ListingFacts } from "@/modules/listings/listing-facts";
import type { SavedListing } from "@/modules/listings/schema";
import {
  parseStoredListings,
  readStoredListings,
} from "@/modules/listings/storage";
import { featureLabels } from "@/modules/needs/labels";
import type { Currency, Needs } from "@/modules/needs/schema";
import {
  parseStoredNeeds,
  readStoredText,
  type StoredNeeds,
} from "@/modules/needs/storage";
import { matchRows } from "./match-rows";
import { rankListings } from "./rank-listings";
import type { Match, NeedKey, ShortlistResult } from "./schema";

const subscribeToNothing = () => () => {};

const needLabels: Record<NeedKey, string> = {
  budget: "Presupuesto",
  districts: "Distrito",
  bedrooms: "Dormitorios",
  areaM2: "Área",
  ...featureLabels,
};

type Market = { districts: District[]; rate: ExchangeRate | null };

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

function MatchItem({ match, currency }: { match: Match; currency: Currency }) {
  const { listing, checks } = match;
  const toConfirm = checks
    .filter(
      ({ priority, outcome }) => priority === "must" && outcome === "unknown",
    )
    .map(({ need }) => needLabels[need]);
  return (
    <li className="space-y-1 py-4">
      <h2 className="font-semibold">
        {listing.facts.district ?? "Distrito no indicado"}
      </h2>
      {toConfirm.length > 0 && <p>Por confirmar: {toConfirm.join(", ")}</p>}
      <ListingFacts
        rows={matchRows(match, currency)}
        url={listing.source.url}
      />
    </li>
  );
}

function Result({
  result,
  currency,
}: {
  result: ShortlistResult["result"];
  currency: Currency;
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
        <ol className="list-decimal divide-y divide-current/15 pl-6">
          {result.matches.map((match, position) => (
            <MatchItem key={position} match={match} currency={currency} />
          ))}
        </ol>
      );
  }
}

function Ranked({
  needs,
  listings,
  districts,
  rate,
}: Market & { needs: Needs; listings: Match["listing"][] }) {
  const shortlist = rankListings({ needs, listings, districts, rate });
  return (
    <div className="space-y-4">
      <RateNote rate={shortlist.rate} />
      <Result result={shortlist.result} currency={needs.budget.currency} />
    </div>
  );
}

function FromStored({
  needs,
  listings,
  ...market
}: Market & { needs: StoredNeeds; listings: Stored<Match["listing"][]> }) {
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
      {...market}
      needs={needs.needs}
      listings={listings.status === "saved" ? listings.value : []}
    />
  );
}

function FromBrowser(market: Market) {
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
      {...market}
      needs={parseStoredNeeds(needs)}
      listings={parseStoredListings(listings)}
    />
  );
}

export function Shortlist({
  account,
  ...market
}: Market & { account?: { needs: StoredNeeds; listings: SavedListing[] } }) {
  if (!account) return <FromBrowser {...market} />;
  return (
    <FromStored
      {...market}
      needs={account.needs}
      listings={{ status: "saved", value: account.listings }}
    />
  );
}
