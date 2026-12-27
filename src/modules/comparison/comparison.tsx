"use client";

import { RentOnlyNotice } from "@/modules/needs/rent-only-notice";
import { isPurchase } from "@/modules/needs/schema";
import { useStoredText } from "@/modules/needs/use-stored-text";
import { Button } from "@/components/button";
import { CheckRow, Hint } from "@/components/field";
import { TextButton, TextLink } from "@/components/link";
import { ErrorNotice, WaitNotice } from "@/components/notice";

import {
  useEffect,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react";
import type { Stored } from "@/lib/browser-storage";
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
import type { Needs } from "@/modules/needs/schema";
import {
  parseStoredNeeds,
  readStoredText,
  type StoredNeeds,
} from "@/modules/needs/storage";
import {
  homesNotLoaded,
  homesNotLoadedUncharged,
} from "@/modules/shared-listings/labels";
import { NeedsMissing, NextStep } from "@/modules/shortlist/needs-gate";
import type { SharedSelection } from "@/modules/shortlist/rank-listings";
import { RateNote } from "@/modules/shortlist/rate-note";
import type { RankedListing, SharedHome } from "@/modules/shortlist/schema";
import {
  compareHomes,
  comparisonRequest,
  sharedInOptions,
  type ComparedHomes,
} from "./compare-homes";
import { compareLimits } from "./compare-rows";
import { ComparisonTable } from "./comparison-table";
import type { Opening } from "./own-comparison";

const subscribeToNothing = () => () => {};

type Setup = { districts: District[]; rate: ExchangeRate | null };
type SelectShared = (
  needs: Needs,
) => Promise<SharedSelection & { extractoUnavailable: boolean }>;
export type Account = {
  needs: StoredNeeds;
  homes: RankedListing[];
  credits: Credits;
  extractoUnavailable: boolean;
  compare: (input: { ids: string[]; pay: boolean }) => Promise<Opening>;
};
type Action = {
  label: string;
  note?: ReactNode;
  disabled?: boolean;
  offer?: ReactNode;
};

function goneMessage(ids: string[], homes: RankedListing[]): string {
  const names = ids.map((id) => {
    const home = homes.find((candidate) => candidate.id === id);
    return home ? listingTitle(home.facts) : id;
  });
  const verb = names.length === 1 ? "puede" : "pueden";
  return `Ya no se ${verb} comparar: ${names.join(", ")}. No se cobró nada.`;
}

function Picker({
  homes,
  picked,
  actionFor,
  problem,
  onCompare,
}: {
  homes: RankedListing[];
  picked: string[];
  actionFor: (ids: string[]) => Action;
  problem: string | undefined;
  onCompare: (ids: string[]) => void;
}) {
  const [chosen, setChosen] = useState(picked);
  const [refused, setRefused] = useState(false);
  const { min, max } = compareLimits;
  const available = new Set(homes.map(({ id }) => id));
  const selected = chosen.filter((id) => available.has(id));
  const { label, note, disabled, offer } = actionFor(selected);

  function toggle(id: string) {
    setRefused(false);
    setChosen(
      selected.includes(id)
        ? selected.filter((other) => other !== id)
        : [...selected, id],
    );
  }

  function compare(event: FormEvent) {
    event.preventDefault();
    if (selected.length < min || selected.length > max) return setRefused(true);
    onCompare(selected);
  }

  return (
    <form onSubmit={compare} className="space-y-4">
      <fieldset className="rounded-card bg-card px-4 py-2 md:px-5.5">
        <legend className="sr-only">Elige avisos</legend>
        <p aria-hidden="true" className="py-2 font-bold">
          Elige avisos
        </p>
        <ul className="divide-y divide-line border-t border-line">
          {homes.map((home) => {
            const id = home.id ?? "";
            return (
              <li key={id}>
                <CheckRow
                  checked={selected.includes(id)}
                  onChange={() => toggle(id)}
                >
                  <span className="block py-1.5">
                    <span className="block">{listingTitle(home.facts)}</span>
                    {home.sharedBy !== undefined && (
                      <span className="block text-sm text-muted">
                        Compartido por {home.sharedBy}
                      </span>
                    )}
                  </span>
                </CheckRow>
              </li>
            );
          })}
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
  homes,
  homesMissing,
  shown,
  actionFor,
  problem,
  onCompare,
  onBack,
}: {
  homes: RankedListing[];
  homesMissing: boolean;
  shown: ComparedHomes | undefined;
  actionFor: (ids: string[]) => Action;
  problem?: string;
  onCompare: (ids: string[]) => void;
  onBack: () => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);

  if (shown)
    return (
      <>
        <TextButton type="button" onClick={onBack}>
          Elegir otros
        </TextButton>
        <ComparisonTable needs={shown.needs} homes={shown.homes} />
        <RateNote rate={shown.rate} />
      </>
    );
  return (
    <>
      {homesMissing && <ErrorNotice>{homesNotLoaded}</ErrorNotice>}
      {homes.length === 0 ? (
        <>
          {problem && <ErrorNotice>{problem}</ErrorNotice>}
          <p>Aún no tienes avisos.</p>
          <NextStep href="/avisos" label="Agregar un aviso" />
        </>
      ) : (
        <Picker
          homes={homes}
          picked={picked}
          actionFor={actionFor}
          problem={problem}
          onCompare={(ids) => {
            setPicked(ids);
            onCompare(ids);
          }}
        />
      )}
    </>
  );
}

function FreeComparison({
  homes,
  homesMissing,
  ...search
}: Setup & {
  needs: Needs;
  homes: RankedListing[];
  homesMissing: boolean;
}) {
  const [ids, setIds] = useState<string[]>();
  return (
    <Compared
      homes={homes}
      homesMissing={homesMissing}
      shown={ids && compareHomes({ ...search, listings: homes }, ids)}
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
  homes,
  credits: { balance, priceFrom, paid },
  extractoUnavailable,
  compare,
}: Omit<Account, "needs">) {
  const [shown, setShown] = useState<ComparedHomes>();
  const [comparing, setComparing] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [goneIds, setGoneIds] = useState<string[]>([]);
  const available = homes.filter(
    ({ id }) => id === undefined || !goneIds.includes(id),
  );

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
      const opening = await compare({ ids, pay: !isPaid(ids) });
      if (opening.status === "homes_unavailable")
        return setProblem(homesNotLoadedUncharged);
      if (opening.status === "homes_gone") {
        setProblem(goneMessage(opening.ids, available));
        setGoneIds((known) => [...known, ...opening.ids]);
        return;
      }
      if (opening.status === "no_match") return setProblem(failed);
      if (opening.status !== "delivered")
        return setProblem(refusals[opening.status]);
      setShown(opening.result);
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
      homes={available}
      homesMissing={extractoUnavailable}
      shown={shown}
      actionFor={actionFor}
      problem={problem}
      onCompare={open}
      onBack={() => setShown(undefined)}
    />
  );
}

function FreeWithShared({
  needs,
  own,
  selectShared,
  districts,
  rate,
}: Setup & {
  needs: Needs;
  own: SavedListing[];
  selectShared: SelectShared;
}) {
  const [ask] = useState(() => selectShared);
  const [initial] = useState(needs);
  const [loaded, setLoaded] = useState<{
    homes: SharedHome[];
    missing: boolean;
  }>();

  useEffect(() => {
    let active = true;
    ask(initial).then(
      ({ homes, extractoUnavailable }) => {
        if (active) setLoaded({ homes, missing: extractoUnavailable });
      },
      (cause) => {
        console.warn("Shared homes cannot be loaded", cause);
        if (active) setLoaded({ homes: [], missing: true });
      },
    );
    return () => {
      active = false;
    };
  }, [ask, initial]);

  if (!loaded) return <ComparisonSkeleton />;
  const shared = sharedInOptions({
    needs,
    listings: [...own, ...loaded.homes],
    districts,
    rate,
  });
  return (
    <FreeComparison
      needs={needs}
      homes={[...own.toReversed(), ...shared]}
      homesMissing={loaded.missing}
      districts={districts}
      rate={rate}
    />
  );
}

function BuyingNotice() {
  return (
    <RentOnlyNotice
      title="Comparar funciona por ahora solo para alquileres."
      detail="No mostramos viviendas en alquiler ni cobramos nada por esta búsqueda de compra."
    />
  );
}

function FromStored({
  needs,
  listings,
  selectShared,
  ...setup
}: Setup & {
  needs: StoredNeeds;
  listings: Stored<SavedListing[]>;
  selectShared?: SelectShared;
}) {
  if (needs.status !== "saved") return <NeedsMissing status={needs.status} />;
  const search = needs.needs;
  if (isPurchase(search)) return <BuyingNotice />;
  if (listings.status === "unreadable")
    return (
      <ErrorNotice>No pudimos leer los avisos de este navegador.</ErrorNotice>
    );
  const own = listings.status === "saved" ? listings.value : [];
  if (!selectShared)
    return (
      <FreeComparison
        {...setup}
        needs={search}
        homes={own.toReversed()}
        homesMissing={false}
      />
    );
  return (
    <FreeWithShared
      {...setup}
      needs={search}
      own={own}
      selectShared={selectShared}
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

function FromBrowser(setup: Setup & { selectShared?: SelectShared }) {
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
  if (isPurchase(needs.needs)) return <BuyingNotice />;
  return <PaidComparison {...account} />;
}

export function Comparison({
  account,
  selectShared,
  ...setup
}: Setup & { account?: Account; selectShared?: SelectShared }) {
  const inBrowser = useStoredText();
  const search =
    account?.needs ??
    (inBrowser === undefined ? undefined : parseStoredNeeds(inBrowser));
  const buys = search?.status === "saved" && isPurchase(search.needs);
  return (
    <div className="space-y-4">
      {account ? (
        <FromAccount {...account} />
      ) : (
        <FromBrowser {...setup} selectShared={selectShared} />
      )}
      <TextLink href="/opciones" layout="centered">
        {buys ? "Volver a mis opciones en venta" : "Volver a mis opciones"}
      </TextLink>
    </div>
  );
}
