"use client";

import { isPurchase, type PurchaseNeeds } from "@/modules/needs/schema";
import { useStoredText } from "@/modules/needs/use-stored-text";
import { Button, ButtonLink } from "@/components/button";
import { Card } from "@/components/card";
import { CheckRow, Hint } from "@/components/field";
import { ErrorNotice, WaitNotice } from "@/components/notice";
import { Page, PageTitle } from "@/components/page";
import { StickyBar } from "@/components/sticky-bar";
import { Tile } from "@/components/tile";

import {
  createContext,
  useContext,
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
import { HomePhoto } from "@/modules/shortlist/home-photo";
import { NeedsMissing, NextStep } from "@/modules/shortlist/needs-gate";
import type { SharedSelection } from "@/modules/shortlist/rank-listings";
import { RateNote } from "@/modules/shortlist/rate-note";
import {
  maxMatches,
  type RankedListing,
  type SharedHome,
} from "@/modules/shortlist/schema";
import type { SalesSelection } from "@/modules/shortlist/own-sales";
import { assessSales } from "@/modules/shortlist/rank-sales";
import {
  compareHomes,
  comparisonRequest,
  compareSales,
  rentalNeeds,
  sharedInOptions,
  type ComparedHomes,
} from "./compare-homes";
import { compareLimits } from "./compare-rows";
import { ComparisonTable } from "./comparison-table";
import {
  savedInBrowser,
  type ReadSavedToCompare,
  type SavedToCompare,
} from "./saved-to-compare";
import type { Opening, OwnSales } from "./own-comparison";
import {
  buyingGroups,
  mixedMessage,
  rentalGroups,
  sameHomeMessage,
  savedNotes,
  type PickerGroup,
  type PickerHome,
} from "./picker-homes";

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
  sales?: OwnSales;
  savedIds?: string[];
  compare: (input: { ids: string[]; pay: boolean }) => Promise<Opening>;
};
type Action = {
  label: string;
  reopens?: boolean;
  note?: ReactNode;
  disabled?: boolean;
  busy?: boolean;
  offer?: ReactNode;
};

type GroupsFor = (chosen: string[]) => PickerGroup[];
type SelectSales = (needs: PurchaseNeeds) => Promise<SalesSelection>;

const BuysContext = createContext(false);

function Screen({
  action,
  children,
}: {
  action?: ReactNode;
  children: ReactNode;
}) {
  const buys = useContext(BuysContext);
  return (
    <Page title={<PageTitle>Compara</PageTitle>} action={action}>
      <div className="space-y-4">
        {children}
        <ButtonLink
          href="/opciones"
          kind="quiet"
          compact
          className="w-full md:-ml-3 md:w-fit"
        >
          {buys ? "Volver a mis opciones en venta" : "Volver a mis opciones"}
        </ButtonLink>
      </div>
    </Page>
  );
}

function goneMessage(ids: string[], homes: PickerHome[]): string {
  const names = ids.map(
    (id) => homes.find((home) => home.id === id)?.title ?? id,
  );
  const verb = names.length === 1 ? "puede" : "pueden";
  return `Ya no se ${verb} comparar: ${names.join(", ")}. No se cobró nada.`;
}

function Group({
  group: { heading, blocked, homes },
  selected,
  onToggle,
}: {
  group: PickerGroup;
  selected: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <>
      {heading && <h2 className="pb-1 pt-3 text-lg">{heading}</h2>}
      {blocked && (
        <p role="status" className="pb-2 text-sm">
          {blocked}
        </p>
      )}
      <ul className="divide-y divide-line">
        {homes.map(({ id, title, detail, photo }) => (
          <li
            key={id}
            className={blocked === undefined ? undefined : "text-muted"}
          >
            <CheckRow
              checked={selected.includes(id)}
              disabled={blocked !== undefined && !selected.includes(id)}
              onChange={() => onToggle(id)}
            >
              <span className="flex min-h-14 items-center gap-3 py-1.5">
                <span className="relative size-11 shrink-0 overflow-hidden rounded-[6px]">
                  <Tile id={id} className="size-full" />
                  {photo && (
                    <HomePhoto
                      key={photo}
                      address={photo}
                      alt=""
                      sizes="2.75rem"
                    />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold">{title}</span>
                  {detail && (
                    <span className="block text-sm text-muted">{detail}</span>
                  )}
                </span>
              </span>
            </CheckRow>
          </li>
        ))}
      </ul>
    </>
  );
}

function Picker({
  missing,
  groupsFor,
  picked,
  actionFor,
  problem,
  onCompare,
}: {
  missing: ReactNode;
  groupsFor: GroupsFor;
  picked: string[];
  actionFor: (ids: string[]) => Action;
  problem: string | undefined;
  onCompare: (ids: string[]) => void;
}) {
  const [chosen, setChosen] = useState(picked);
  const [refused, setRefused] = useState(false);
  const { min, max } = compareLimits;
  const available = new Set(
    groupsFor([]).flatMap(({ homes }) => homes.map(({ id }) => id)),
  );
  const selected = chosen.filter((id) => available.has(id));
  const { label, reopens, note, disabled, busy, offer } = actionFor(selected);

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
    if (!reopens && (selected.length < min || selected.length > max))
      return setRefused(true);
    onCompare(selected);
  }

  return (
    <form onSubmit={compare} className="space-y-4">
      <fieldset className="rounded-card bg-card p-4 md:p-5.5">
        <legend className="sr-only">Elige avisos</legend>
        <p
          aria-hidden="true"
          className="pb-2 font-display text-[1.375rem] font-bold leading-tight"
        >
          Elige avisos
        </p>
        {missing && <div className="pb-2">{missing}</div>}
        {groupsFor(selected).map((group) => (
          <Group
            key={group.heading ?? "all"}
            group={group}
            selected={selected}
            onToggle={toggle}
          />
        ))}
      </fieldset>
      <StickyBar>
        {refused && (
          <ErrorNotice>
            Elige de {min} a {max} avisos.
          </ErrorNotice>
        )}
        {problem && <ErrorNotice>{problem}</ErrorNotice>}
        <div
          className={`flex flex-col gap-2 ${disabled ? "" : "md:flex-row md:items-center md:justify-between"}`}
        >
          <Button type="submit" disabled={disabled} busy={busy}>
            {label}
          </Button>
          {note &&
            (disabled ? (
              <WaitNotice>{note}</WaitNotice>
            ) : (
              <Hint className="text-center md:text-right">{note}</Hint>
            ))}
        </div>
        {offer}
      </StickyBar>
    </form>
  );
}

const noRentals = (
  <>
    <p>Aún no tienes avisos.</p>
    <NextStep href="/avisos" label="Agregar un aviso" />
  </>
);
const noBuyingHomes = (
  <p>
    Aún no tienes avisos para comparar. Aquí aparecen los avisos en venta de tus
    opciones.
  </p>
);

function Compared({
  empty = noRentals,
  groupsFor,
  homesMissing,
  savedIds,
  shown,
  actionFor,
  problem,
  onCompare,
  onBack,
}: {
  empty?: ReactNode;
  savedIds: string[];
  groupsFor: GroupsFor;
  homesMissing: boolean;
  shown: ComparedHomes | undefined;
  actionFor: (ids: string[]) => Action;
  problem?: string;
  onCompare: (ids: string[]) => void;
  onBack: () => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const buys = useContext(BuysContext);
  const notes = savedNotes(savedIds, buys);
  const missing = (homesMissing || notes.length > 0) && (
    <div className="space-y-2">
      {homesMissing && <ErrorNotice>{homesNotLoaded}</ErrorNotice>}
      {notes.map((note) => (
        <Hint key={note}>{note}</Hint>
      ))}
    </div>
  );

  if (shown)
    return (
      <Screen
        action={
          <Button type="button" kind="quiet" icon="restart" onClick={onBack}>
            Elegir otros
          </Button>
        }
      >
        <ComparisonTable compared={shown} />
        <RateNote rate={shown.rate} />
      </Screen>
    );
  return (
    <Screen>
      {groupsFor([]).every(({ homes }) => homes.length === 0) ? (
        <>
          <Card className="space-y-4">
            {missing}
            {problem && <ErrorNotice>{problem}</ErrorNotice>}
            {empty}
          </Card>
        </>
      ) : (
        <Picker
          missing={missing}
          groupsFor={groupsFor}
          picked={picked}
          actionFor={actionFor}
          problem={problem}
          onCompare={(ids) => {
            setPicked(ids);
            onCompare(ids);
          }}
        />
      )}
    </Screen>
  );
}

function FreeComparison({
  homes,
  homesMissing,
  savedIds = [],
  ...search
}: Setup & {
  needs: Needs;
  homes: RankedListing[];
  homesMissing: boolean;
  savedIds?: string[];
}) {
  const [ids, setIds] = useState<string[]>();
  return (
    <Compared
      groupsFor={() => rentalGroups(homes, savedIds)}
      homesMissing={homesMissing}
      savedIds={savedIds}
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
  sales,
  credits: { balance, priceFrom, paid },
  extractoUnavailable,
  savedIds = [],
  compare,
}: Omit<Account, "needs">) {
  const [shown, setShown] = useState<ComparedHomes>();
  const [comparing, setComparing] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [goneIds, setGoneIds] = useState<string[]>([]);
  const rentals = homes.filter(
    ({ id }) => id === undefined || !goneIds.includes(id),
  );
  const saleHomes = sales?.homes.filter(
    ({ listing }) => !goneIds.includes(listing.id),
  );
  const groupsFor: GroupsFor = (chosen) =>
    saleHomes
      ? buyingGroups(saleHomes, rentals, chosen, savedIds)
      : rentalGroups(rentals, savedIds);

  function isPaid(ids: string[]) {
    return paid.includes(comparisonRequest(ids));
  }

  function actionFor(ids: string[]): Action {
    if (comparing) return { label: "Comparando…", disabled: true, busy: true };
    if (isPaid(ids))
      return {
        label: "Comparar",
        reopens: true,
        note: "Ya pagaste esta comparación.",
      };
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
      if (opening.status === "mixed") return setProblem(mixedMessage);
      if (opening.status === "same_home") return setProblem(sameHomeMessage);
      if (opening.status === "homes_gone") {
        const offered = groupsFor([]).flatMap(({ homes }) => homes);
        setProblem(goneMessage(opening.ids, offered));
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
      empty={sales && noBuyingHomes}
      groupsFor={groupsFor}
      homesMissing={extractoUnavailable}
      savedIds={savedIds}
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
  readSaved,
  districts,
  rate,
}: Setup & {
  needs: Needs;
  own: SavedListing[];
  selectShared: SelectShared;
  readSaved?: ReadSavedToCompare;
}) {
  const [ask] = useState(() => selectShared);
  const [askSaved] = useState(() => readSaved);
  const [initial] = useState(needs);
  const [loaded, setLoaded] = useState<{
    homes: SharedHome[];
    missing: boolean;
    saved: SavedToCompare;
  }>();

  useEffect(() => {
    let active = true;
    const shared = ask(initial).catch((cause) => {
      console.warn("Shared homes cannot be loaded", cause);
      return { homes: [], extractoUnavailable: true };
    });
    void Promise.all([shared, savedInBrowser(initial, askSaved)]).then(
      ([{ homes, extractoUnavailable }, saved]) => {
        if (!active) return;
        const missing = extractoUnavailable || saved.missing;
        setLoaded({ homes, missing, saved });
      },
    );
    return () => {
      active = false;
    };
  }, [ask, askSaved, initial]);

  if (!loaded) return <LoadingScreen />;
  const shared = sharedInOptions({
    needs,
    listings: [...own, ...loaded.homes],
    districts,
    rate,
  });
  const offered = new Set(shared.map(({ id }) => id));
  const saved = loaded.saved.rentals.filter(({ id }) => !offered.has(id));
  return (
    <FreeComparison
      needs={needs}
      homes={[...own.toReversed(), ...shared, ...saved]}
      savedIds={loaded.saved.ids}
      homesMissing={loaded.missing}
      districts={districts}
      rate={rate}
    />
  );
}

function FreeBuying({
  needs,
  own,
  selectSales,
  readSaved,
  districts,
  rate,
}: Setup & {
  needs: PurchaseNeeds;
  own: SavedListing[];
  selectSales?: SelectSales;
  readSaved?: ReadSavedToCompare;
}) {
  const [ask] = useState(() => selectSales);
  const [askSaved] = useState(() => readSaved);
  const [initial] = useState(needs);
  const [loaded, setLoaded] = useState<{
    sales: OwnSales;
    missing: boolean;
    saved: SavedToCompare;
  }>();
  const [ids, setIds] = useState<string[]>();

  useEffect(() => {
    let active = true;
    const none: OwnSales = { rate: "not_needed", homes: [] };
    const asked = (ask ? ask(initial) : Promise.resolve(undefined)).catch(
      (cause) => {
        console.warn("Homes for sale cannot be loaded", cause);
        return "failed" as const;
      },
    );
    void Promise.all([asked, savedInBrowser(initial, askSaved)]).then(
      ([answer, saved]) => {
        if (!active) return;
        const selection = answer === "failed" ? undefined : answer;
        const result = selection?.sales.result;
        setLoaded({
          sales:
            selection && result?.status === "ranked"
              ? {
                  rate: selection.sales.rate,
                  homes: result.matches.slice(0, maxMatches),
                }
              : none,
          missing:
            answer === "failed" ||
            saved.missing ||
            (selection?.salesUnavailable ?? false),
          saved,
        });
      },
    );
    return () => {
      active = false;
    };
  }, [ask, askSaved, initial]);

  if (!loaded) return <LoadingScreen />;
  const { missing, saved } = loaded;
  const ranked = new Set(loaded.sales.homes.map(({ listing }) => listing.id));
  const savedSales = assessSales({
    needs,
    listings: saved.sales.filter(({ id }) => !ranked.has(id)),
    districts,
    rate,
  });
  const sales: OwnSales = {
    rate:
      savedSales.rate === "not_needed" ? loaded.sales.rate : savedSales.rate,
    homes: [...loaded.sales.homes, ...savedSales.homes],
  };
  const rentals = [...own.toReversed(), ...saved.rentals];
  const forSale = new Set(sales.homes.map(({ listing }) => listing.id));

  function shown(chosen: string[]): ComparedHomes {
    if (chosen.every((id) => forSale.has(id)))
      return compareSales({ needs, ...sales }, chosen);
    const search = { needs: rentalNeeds(needs), districts, rate };
    return compareHomes({ ...search, listings: rentals }, chosen);
  }

  return (
    <Compared
      empty={noBuyingHomes}
      groupsFor={(chosen) =>
        buyingGroups(sales.homes, rentals, chosen, saved.ids)
      }
      homesMissing={missing}
      savedIds={saved.ids}
      shown={ids && shown(ids)}
      actionFor={() => ({ label: "Comparar" })}
      onCompare={(chosen) => {
        setIds(chosen);
        window.scrollTo(0, 0);
      }}
      onBack={() => setIds(undefined)}
    />
  );
}

function FromStored({
  needs,
  listings,
  selectShared,
  selectSales,
  readSaved,
  ...setup
}: Setup & {
  needs: StoredNeeds;
  listings: Stored<SavedListing[]>;
  selectShared?: SelectShared;
  selectSales?: SelectSales;
  readSaved?: ReadSavedToCompare;
}) {
  if (needs.status !== "saved") return <Missing status={needs.status} />;
  const search = needs.needs;
  if (listings.status === "unreadable")
    return (
      <Screen>
        <ErrorNotice>No pudimos leer los avisos de este navegador.</ErrorNotice>
      </Screen>
    );
  const own = listings.status === "saved" ? listings.value : [];
  if (isPurchase(search))
    return (
      <FreeBuying
        {...setup}
        needs={search}
        own={own}
        selectSales={selectSales}
        readSaved={readSaved}
      />
    );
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
      readSaved={readSaved}
    />
  );
}

function Missing({ status }: { status: StoredNeeds["status"] }) {
  return (
    <Screen>
      <NeedsMissing status={status} />
    </Screen>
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
        className="grid grid-cols-2 overflow-hidden rounded-card bg-card pb-4"
      >
        {skeletonColumns.map((column) => (
          <div key={column} className="space-y-3">
            <span className="block h-16 bg-line md:h-27.5" />
            <span className={`${shape} mx-2.5 h-4.5 w-24`} />
            <span className={`${shape} mx-2.5 h-6.5 w-28`} />
          </div>
        ))}
      </div>
    </div>
  );
}

function LoadingScreen() {
  return (
    <Screen>
      <ComparisonSkeleton />
    </Screen>
  );
}

function FromBrowser(
  setup: Setup & {
    selectShared?: SelectShared;
    selectSales?: SelectSales;
    readSaved?: ReadSavedToCompare;
  },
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
  if (needs === undefined || listings === undefined) return <LoadingScreen />;
  return (
    <FromStored
      {...setup}
      needs={parseStoredNeeds(needs)}
      listings={numberedListings(parseStoredListings(listings))}
    />
  );
}

function FromAccount({ needs, ...account }: Account) {
  if (needs.status !== "saved") return <Missing status={needs.status} />;
  return <PaidComparison {...account} />;
}

export function Comparison({
  account,
  selectShared,
  selectSales,
  readSaved,
  ...setup
}: Setup & {
  account?: Account;
  selectShared?: SelectShared;
  selectSales?: SelectSales;
  readSaved?: ReadSavedToCompare;
}) {
  const inBrowser = useStoredText();
  const search =
    account?.needs ??
    (inBrowser === undefined ? undefined : parseStoredNeeds(inBrowser));
  const buys = search?.status === "saved" && isPurchase(search.needs);
  return (
    <BuysContext value={buys}>
      {account ? (
        <FromAccount {...account} />
      ) : (
        <FromBrowser
          {...setup}
          selectShared={selectShared}
          selectSales={selectSales}
          readSaved={readSaved}
        />
      )}
    </BuysContext>
  );
}
