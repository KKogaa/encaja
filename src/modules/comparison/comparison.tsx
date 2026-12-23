"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import type { Stored } from "@/lib/browser-storage";
import type { District } from "@/modules/districts/schema";
import type { ExchangeRate } from "@/modules/exchange-rate/schema";
import { listingTitle } from "@/modules/listings/saved-listings";
import type { SavedListing } from "@/modules/listings/schema";
import {
  numberedListings,
  parseStoredListings,
  readStoredListings,
} from "@/modules/listings/storage";
import {
  parseStoredNeeds,
  readStoredText,
  type StoredNeeds,
} from "@/modules/needs/storage";
import { NeedsMissing, NextStep } from "@/modules/shortlist/needs-gate";
import { assessListings } from "@/modules/shortlist/rank-listings";
import { RateNote } from "@/modules/shortlist/rate-note";
import { compareLimits } from "./compare-rows";
import { ComparisonTable } from "./comparison-table";

const subscribeToNothing = () => () => {};

type Setup = { districts: District[]; rate: ExchangeRate | null };
type Account = { needs: StoredNeeds; listings: SavedListing[] };

function Picker({
  listings,
  picked,
  onCompare,
}: {
  listings: SavedListing[];
  picked: string[];
  onCompare: (ids: string[]) => void;
}) {
  const [chosen, setChosen] = useState(picked);
  const [refused, setRefused] = useState(false);
  const { min, max } = compareLimits;

  function toggle(id: string) {
    setRefused(false);
    setChosen(
      chosen.includes(id)
        ? chosen.filter((other) => other !== id)
        : [...chosen, id],
    );
  }

  function compare(event: FormEvent) {
    event.preventDefault();
    if (chosen.length < min || chosen.length > max) return setRefused(true);
    onCompare(chosen);
  }

  return (
    <form onSubmit={compare} className="space-y-4">
      <fieldset>
        <legend className="font-semibold">Elige avisos</legend>
        <ul className="divide-y divide-current/15">
          {listings.toReversed().map(({ id, facts }) => (
            <li key={id}>
              <label className="flex cursor-pointer items-center gap-3 py-3">
                <input
                  type="checkbox"
                  checked={chosen.includes(id)}
                  onChange={() => toggle(id)}
                  className="size-5"
                />
                {listingTitle(facts)}
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <div className="bg-background sticky bottom-0 space-y-2 py-2">
        {refused && (
          <p role="alert">
            Elige de {min} a {max} avisos.
          </p>
        )}
        <button
          type="submit"
          className="bg-foreground text-background w-full rounded px-4 py-3 font-semibold"
        >
          Comparar
        </button>
      </div>
    </form>
  );
}

function Compared({
  needs,
  listings,
  districts,
  rate,
}: Setup &
  Pick<Account, "listings"> & {
    needs: Extract<StoredNeeds, { status: "saved" }>["needs"];
  }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);

  if (listings.length === 0)
    return (
      <>
        <p>Aún no tienes avisos.</p>
        <NextStep href="/avisos" label="Agregar un aviso" />
      </>
    );
  if (!comparing)
    return (
      <Picker
        listings={listings}
        picked={picked}
        onCompare={(ids) => {
          setPicked(ids);
          setComparing(true);
          window.scrollTo(0, 0);
        }}
      />
    );
  const assessed = assessListings({
    needs,
    listings: listings.toReversed().filter(({ id }) => picked.includes(id)),
    districts,
    rate,
  });
  return (
    <>
      <button
        type="button"
        onClick={() => setComparing(false)}
        className="py-2 underline"
      >
        Elegir otros
      </button>
      <ComparisonTable needs={needs} homes={assessed.homes} />
      <RateNote rate={assessed.rate} />
    </>
  );
}

function FromStored({
  needs,
  listings,
  ...setup
}: Setup & { needs: StoredNeeds; listings: Stored<SavedListing[]> }) {
  if (needs.status !== "saved") return <NeedsMissing status={needs.status} />;
  if (listings.status === "unreadable")
    return <p role="alert">No pudimos leer los avisos de este navegador.</p>;
  return (
    <Compared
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
      listings={numberedListings(parseStoredListings(listings))}
    />
  );
}

export function Comparison({
  account,
  ...setup
}: Setup & { account?: Account }) {
  return (
    <div className="space-y-4">
      {account ? (
        <FromStored
          {...setup}
          needs={account.needs}
          listings={{ status: "saved", value: account.listings }}
        />
      ) : (
        <FromBrowser {...setup} />
      )}
      <Link href="/opciones" className="block py-2 text-center underline">
        Volver a mis opciones
      </Link>
    </div>
  );
}
