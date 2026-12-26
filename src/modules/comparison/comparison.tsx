"use client";

import { Button } from "@/components/button";
import { CheckRow, Hint } from "@/components/field";
import { TextButton, TextLink } from "@/components/link";
import { ErrorNotice, WaitNotice } from "@/components/notice";

import {
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react";
import type { Stored } from "@/lib/browser-storage";
import type { Delivery } from "@/modules/credits/data";
import { BuyCredits, notOnSale } from "@/modules/credits/buy-credits";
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
type Action = {
  label: string;
  note?: ReactNode;
  disabled?: boolean;
  offer?: ReactNode;
};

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
  const { label, note, disabled, offer } = actionFor(chosen);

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
      <fieldset className="rounded-card bg-card px-4 py-2 md:px-5.5">
        <legend className="sr-only">Elige avisos</legend>
        <p aria-hidden="true" className="py-2 font-bold">
          Elige avisos
        </p>
        <ul className="divide-y divide-line border-t border-line">
          {listings.toReversed().map(({ id, facts }) => (
            <li key={id}>
              <CheckRow
                checked={chosen.includes(id)}
                onChange={() => toggle(id)}
              >
                {listingTitle(facts)}
              </CheckRow>
            </li>
          ))}
        </ul>
      </fieldset>
      <div className="sticky bottom-0 -mx-5 space-y-2 border-t border-line bg-card px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] md:mx-0 md:px-5.5">
        {refused && (
          <ErrorNotice>
            Elige de {min} a {max} avisos.
          </ErrorNotice>
        )}
        {problem && <ErrorNotice>{problem}</ErrorNotice>}
        <Button type="submit" disabled={disabled}>
          {label}
        </Button>
        {note &&
          (disabled ? <WaitNotice>{note}</WaitNotice> : <Hint>{note}</Hint>)}
        {offer}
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
      <TextButton type="button" onClick={onBack}>
        Elegir otros
      </TextButton>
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
  credits: { balance, priceFrom, paid },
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
        note: [
          problem !== noCredits && noCredits,
          priceFrom === undefined && notOnSale,
        ]
          .filter(Boolean)
          .join(" "),
        offer: priceFrom !== undefined && (
          <BuyCredits
            priceFrom={priceFrom}
            from="/comparar"
            variant="secondary"
          />
        ),
        disabled: true,
      };
    return {
      label: priced("Comparar"),
      note: `Volver a compararlos es gratis. ${balanceText(balance)}`,
    };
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
    return (
      <ErrorNotice>No pudimos leer los avisos de este navegador.</ErrorNotice>
    );
  return (
    <FreeComparison
      {...setup}
      needs={needs.needs}
      listings={listings.status === "saved" ? listings.value : []}
    />
  );
}

const skeletonColumns = ["first", "second"];
const shape = "block rounded bg-line";

export function ComparisonSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Cargando…</span>
      <div
        aria-hidden="true"
        className="grid grid-cols-2 gap-1 overflow-hidden rounded-card bg-card pb-4"
      >
        {skeletonColumns.map((column) => (
          <div key={column} className="space-y-3">
            <span className="block aspect-square bg-line md:aspect-auto md:h-32.5" />
            <span className={`${shape} mx-2.5 h-4.5 w-24`} />
            <span className={`${shape} mx-2.5 h-6.5 w-28`} />
          </div>
        ))}
      </div>
    </div>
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
    return <ComparisonSkeleton />;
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
      <TextLink href="/opciones" layout="centered">
        Volver a mis opciones
      </TextLink>
    </div>
  );
}
