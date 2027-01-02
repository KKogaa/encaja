"use client";

import { Button, ButtonLink } from "@/components/button";
import { Card } from "@/components/card";
import { ErrorNotice, WaitNotice } from "@/components/notice";
import { Page, PageTitle } from "@/components/page";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Stored } from "@/lib/browser-storage";
import { nextListCost, refinementCount } from "@/modules/credits/labels";
import type { Credits } from "@/modules/credits/schema";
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
import { isPurchase, type Currency, type Needs } from "@/modules/needs/schema";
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
import { AdjustForm } from "./adjust-form";
import type { AdjustRequest, Adjuster } from "./adjust-request";
import { AdjustmentSummary } from "./adjustment-summary";
import { applyRequest } from "./apply-request";
import { changedNeeds, compareShortlists } from "./compare-shortlists";
import { LoadingHomes } from "./loading-homes";
import { Matches, type Answers, type Explain } from "./matches";
import { NeedsMissing, NextStep } from "./needs-gate";
import { Offer, type OpenShortlist } from "./offer";
import type { SelectProjects } from "./project-section";
import { RateNote } from "./rate-note";
import { AccountSales, SalesHere, type SelectSales } from "./sales-view";
import type { SaleShortlistResult } from "./sale-schema";
import {
  nothingLeftOut,
  rankListings,
  type SharedSelection,
} from "./rank-listings";
import { mostExcluding } from "./result-text";
import { maxListed, type Match, type ShortlistResult } from "./schema";

const subscribeToNothing = () => () => {};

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

async function keepNeedsInBrowser(needs: Needs) {
  if (!storeNeeds(needs)) throw new Error("The browser does not allow saving");
}

async function keepInBrowser(listingId: string, visit: Visit) {
  if (!storeVisit(listingId, visit))
    throw new Error("The browser does not allow saving");
}

function RentalsPage({ children }: { children: ReactNode }) {
  return <Page title={<PageTitle>Tus opciones</PageTitle>}>{children}</Page>;
}

function Result({
  result,
  previous,
  currency,
  askedKind,
  explain,
  answers,
  charges,
}: {
  result: ShortlistResult["result"];
  previous: Match[] | undefined;
  currency: Currency;
  askedKind?: Needs["homeKind"];
  explain: Explain;
  answers: Answers;
  charges: boolean;
}) {
  switch (result.status) {
    case "no_listings":
      return (
        <Card className="space-y-4">
          <p>Aún no tienes avisos.</p>
          <NextStep href="/avisos" label="Agregar un aviso" />
        </Card>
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
          askedKind={askedKind}
          paid={charges}
        />
      );
  }
}

function matchesOf(shortlist: ShortlistResult | undefined): Match[] {
  return shortlist?.result.status === "ranked" ? shortlist.result.matches : [];
}

export function adjustingCost(credits: Omit<Credits, "paid">): string {
  const { freeRefinements } = credits;
  return freeRefinements > 0
    ? `${freeRefinements === 1 ? "Te queda" : "Te quedan"} ${refinementCount(freeRefinements)} gratis.`
    : nextListCost(credits);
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
  const comparison = last
    ? compareShortlists({
        before: last.before,
        after: needs,
        previousMatches: last.matches,
        matches,
        districts,
        rate,
        hasShortlist: shortlist !== undefined,
      })
    : undefined;
  const previous = comparison?.previous;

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
    <>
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
      {last && comparison && (
        <AdjustmentSummary
          changed={comparison.changed}
          notes={last.notes}
          dropped={comparison.dropped}
          sameOrder={comparison.sameOrder}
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
            askedKind={needs.homeKind}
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
        <div>
          {hasOwnListings || matches.length >= 2 ? (
            <ButtonLink
              href="/comparar"
              kind="secondary"
              size="small"
              compact
              icon="compare"
              className="w-fit"
            >
              Comparar avisos
            </ButtonLink>
          ) : (
            <ButtonLink href="/avisos" kind="quiet" size="small" icon="plus">
              Agregar un aviso
            </ButtonLink>
          )}
        </div>
      )}
    </>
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
      <>
        <ErrorNotice>No pudimos cargar tus opciones.</ErrorNotice>
        <Button type="button" icon="restart" onClick={shared.retry}>
          Reintentar
        </Button>
      </>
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
            maxListed,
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
  selectSales,
  selectProjects,
  ...setup
}: Setup & {
  needs: StoredNeeds;
  saveNeeds: SaveNeeds;
  listings: Stored<SavedListing[]>;
  selectShared: SelectShared | undefined;
  selectSales: SelectSales | undefined;
  selectProjects: SelectProjects | undefined;
  answers: Answers;
}) {
  if (needs.status !== "saved")
    return (
      <RentalsPage>
        <NeedsMissing status={needs.status} />
      </RentalsPage>
    );
  const search = needs.needs;
  if (isPurchase(search))
    return (
      selectSales && (
        <SalesHere
          needs={search}
          selectSales={selectSales}
          selectProjects={selectProjects}
        />
      )
    );
  if (stored.status === "unreadable")
    return (
      <RentalsPage>
        <ErrorNotice>No pudimos leer los avisos de este navegador.</ErrorNotice>
      </RentalsPage>
    );
  const own = stored.status === "saved" ? stored.value : [];
  return (
    <RentalsPage>
      <RankedHere {...setup} needs={search} own={own} />
    </RentalsPage>
  );
}

function FromBrowser(
  setup: Setup & {
    selectShared: SelectShared | undefined;
    selectSales: SelectSales | undefined;
    selectProjects: SelectProjects | undefined;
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
  const visits = useSyncExternalStore(
    subscribeToNothing,
    readStoredVisits,
    () => undefined,
  );
  if (needs === undefined || listings === undefined || visits === undefined)
    return (
      <RentalsPage>
        <LoadingHomes />
      </RentalsPage>
    );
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
  sales?: SaleShortlistResult;
  salesUnavailable?: boolean;
};

export function Shortlist({
  account,
  selectShared,
  selectSales,
  selectProjects,
  ...setup
}: Setup & {
  account?: Account;
  selectShared?: SelectShared;
  selectSales?: SelectSales;
  selectProjects?: SelectProjects;
}) {
  if (!account)
    return (
      <FromBrowser
        {...setup}
        selectShared={selectShared}
        selectSales={selectSales}
        selectProjects={selectProjects}
      />
    );
  const { needs, credits, open } = account;
  if (needs.status !== "saved")
    return (
      <RentalsPage>
        <NeedsMissing status={needs.status} />
      </RentalsPage>
    );
  const search = needs.needs;
  if (isPurchase(search))
    return (
      <AccountSales
        needs={search}
        selectProjects={selectProjects}
        sales={account.sales}
        unavailable={account.salesUnavailable === true}
        credits={credits}
        open={open}
      />
    );
  return (
    <RentalsPage>
      <Ranked
        {...setup}
        needs={search}
        saveNeeds={account.saveNeeds}
        shortlistFor={() => account.shortlist}
        hasOwnListings={account.hasOwnListings}
        homesMissingFor={() => account.extractoUnavailable}
        payment={{ credits, open }}
        answers={{
          saved: account.visits,
          save: (listingId, visit) =>
            account.saveVisit({ listingId, ...visit }),
        }}
      />
    </RentalsPage>
  );
}
