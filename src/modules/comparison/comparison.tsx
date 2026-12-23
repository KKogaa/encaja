"use client";

import Link from "next/link";
import {
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react";
import type { Stored } from "@/lib/browser-storage";
import type { Delivery } from "@/modules/credits/data";
import { BuyCredits } from "@/modules/credits/buy-credits";
import {
  balanceText,
  failed,
  noCredits,
  priced,
  refusals,
} from "@/modules/credits/labels";
import { resultPrice, type Credits } from "@/modules/credits/schema";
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
import { RateNote } from "@/modules/shortlist/rate-note";
import {
  compareHomes,
  comparisonRequest,
  type ComparedHomes,
} from "./compare-homes";
import { compareLimits } from "./compare-rows";
import { ComparisonTable } from "./comparison-table";

const subscribeToNothing = () => () => {};

type Setup = { districts: District[]; rate: ExchangeRate | null };
export type Account = {
  needs: StoredNeeds;
  listings: SavedListing[];
  credits: Credits;
  compare: (input: {
    ids: string[];
    pay: boolean;
  }) => Promise<Delivery<ComparedHomes>>;
};
type Action = { label: string; note?: ReactNode; disabled?: boolean };

function Picker({
  listings,
  picked,
  actionFor,
  problem,
  onCompare,
}: {
  listings: SavedListing[];
  picked: string[];
  actionFor: (ids: string[]) => Action;
  problem: string | undefined;
  onCompare: (ids: string[]) => void;
}) {
  const [chosen, setChosen] = useState(picked);
  const [refused, setRefused] = useState(false);
  const { min, max } = compareLimits;
  const { label, note, disabled } = actionFor(chosen);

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
        {problem && <p role="alert">{problem}</p>}
        <button
          type="submit"
          disabled={disabled}
          className="bg-foreground text-background w-full rounded px-4 py-3 font-semibold disabled:opacity-60"
        >
          {label}
        </button>
        {note && <p className="text-sm">{note}</p>}
      </div>
    </form>
  );
}

function Compared({
  listings,
  shown,
  actionFor,
  problem,
  onCompare,
  onBack,
}: {
  listings: SavedListing[];
  shown: ComparedHomes | undefined;
  actionFor: (ids: string[]) => Action;
  problem?: string;
  onCompare: (ids: string[]) => void;
  onBack: () => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);

  if (listings.length === 0)
    return (
      <>
        <p>Aún no tienes avisos.</p>
        <NextStep href="/avisos" label="Agregar un aviso" />
      </>
    );
  if (!shown)
    return (
      <Picker
        listings={listings}
        picked={picked}
        actionFor={actionFor}
        problem={problem}
        onCompare={(ids) => {
          setPicked(ids);
          onCompare(ids);
        }}
      />
    );
  return (
    <>
      <button type="button" onClick={onBack} className="py-2 underline">
        Elegir otros
      </button>
      <ComparisonTable needs={shown.needs} homes={shown.homes} />
      <RateNote rate={shown.rate} />
    </>
  );
}

function FreeComparison(search: Parameters<typeof compareHomes>[0]) {
  const [ids, setIds] = useState<string[]>();
  return (
    <Compared
      listings={search.listings}
      shown={ids && compareHomes(search, ids)}
      actionFor={() => ({ label: "Comparar" })}
      onCompare={(chosen) => {
        setIds(chosen);
        window.scrollTo(0, 0);
      }}
      onBack={() => setIds(undefined)}
    />
  );
}

function PaidComparison({
  listings,
  credits: { balance, onSale, paid },
  compare,
}: Omit<Account, "needs">) {
  const [shown, setShown] = useState<ComparedHomes>();
  const [comparing, setComparing] = useState(false);
  const [problem, setProblem] = useState<string>();

  function isPaid(ids: string[]) {
    return paid.includes(comparisonRequest(ids));
  }

  function actionFor(ids: string[]): Action {
    if (comparing) return { label: "Comparando…", disabled: true };
    if (isPaid(ids))
      return { label: "Comparar", note: "Ya pagaste esta comparación." };
    if (balance < resultPrice)
      return {
        label: priced("Comparar"),
        note: (
          <>
            {problem !== noCredits && noCredits} <BuyCredits onSale={onSale} />
          </>
        ),
        disabled: true,
      };
    return { label: priced("Comparar"), note: balanceText(balance) };
  }

  async function open(ids: string[]) {
    setComparing(true);
    setProblem(undefined);
    try {
      const delivery = await compare({ ids, pay: !isPaid(ids) });
      if (delivery.status === "no_match") return setProblem(failed);
      if (delivery.status !== "delivered")
        return setProblem(refusals[delivery.status]);
      setShown(delivery.result);
      window.scrollTo(0, 0);
    } catch (cause) {
      console.warn("The comparison cannot be opened", cause);
      setProblem(failed);
    } finally {
      setComparing(false);
    }
  }

  return (
    <Compared
      listings={listings}
      shown={shown}
      actionFor={actionFor}
      problem={problem}
      onCompare={open}
      onBack={() => setShown(undefined)}
    />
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
    <FreeComparison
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

function FromAccount({ needs, ...account }: Account) {
  if (needs.status !== "saved") return <NeedsMissing status={needs.status} />;
  return <PaidComparison {...account} />;
}

export function Comparison({
  account,
  ...setup
}: Setup & { account?: Account }) {
  return (
    <div className="space-y-4">
      {account ? <FromAccount {...account} /> : <FromBrowser {...setup} />}
      <Link href="/opciones" className="block py-2 text-center underline">
        Volver a mis opciones
      </Link>
    </div>
  );
}
