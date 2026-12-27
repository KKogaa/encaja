"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/button";
import { ErrorNotice } from "@/components/notice";
import { Page, PageTitle } from "@/components/page";
import type { Credits } from "@/modules/credits/schema";
import type { PurchaseNeeds } from "@/modules/needs/schema";
import {
  homesNotLoaded,
  homesNotLoadedUncharged,
} from "@/modules/shared-listings/labels";
import { LoadingHomes } from "./loading-homes";
import { Offer, type OpenShortlist } from "./offer";
import type { SaleListing } from "@/modules/listings/sale-listing";
import {
  parseStoredSaleListings,
  readStoredSaleListings,
  saleListingsIn,
} from "@/modules/listings/storage";
import { matchConfig } from "./match-config";
import { ProjectsHere, type SelectProjects } from "./project-section";
import type { SalesSelection } from "./own-sales";
import { SaleResult, saleSources } from "./sale-result";
import type { SaleShortlistResult } from "./sale-schema";

export type SelectSales = (
  needs: PurchaseNeeds,
  pasted: SaleListing[],
) => Promise<SalesSelection>;

function ChangeNeeds() {
  return (
    <ButtonLink href="/necesidades" kind="quiet" size="small" icon="pencil">
      Cambiar lo que necesito
    </ButtonLink>
  );
}

function SalesPage({
  sales,
  children,
}: {
  sales?: SaleShortlistResult;
  children: ReactNode;
}) {
  return (
    <Page
      title={<PageTitle>Tus opciones en venta</PageTitle>}
      intro={sales && saleSources(sales.result)}
      overlap
    >
      {children}
    </Page>
  );
}

function LoadFailed({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <SalesPage>
      <ErrorNotice>{message}</ErrorNotice>
      <Button type="button" icon="restart" onClick={onRetry}>
        Reintentar
      </Button>
      <ChangeNeeds />
    </SalesPage>
  );
}

export function SalesHere({
  needs,
  selectSales,
  selectProjects,
}: {
  needs: PurchaseNeeds;
  selectSales: SelectSales;
  selectProjects?: SelectProjects;
}) {
  const [ask] = useState(() => selectSales);
  const [asked] = useState(needs);
  const [selection, setSelection] = useState<SalesSelection>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const pasted = saleListingsIn(
      parseStoredSaleListings(readStoredSaleListings()),
    ).slice(-matchConfig.maxBrowserSales);
    ask(asked, pasted).then(setSelection, () => setFailed(true));
  }, [ask, asked, attempt]);

  function retry() {
    setFailed(false);
    setSelection(undefined);
    setAttempt((tried) => tried + 1);
  }

  if (failed)
    return (
      <LoadFailed message="No pudimos cargar tus opciones." onRetry={retry} />
    );
  if (!selection)
    return (
      <SalesPage>
        <LoadingHomes />
      </SalesPage>
    );
  if (selection.salesUnavailable || !selection.sales)
    return <LoadFailed message={homesNotLoaded} onRetry={retry} />;
  return (
    <SalesPage sales={selection.sales}>
      <SaleResult {...selection.sales} sourcesInBand />
      {selectProjects && (
        <ProjectsHere
          needs={asked}
          selectProjects={selectProjects}
          homesRate={selection.sales.rate}
        />
      )}
      <ChangeNeeds />
    </SalesPage>
  );
}

export function AccountSales({
  sales,
  unavailable,
  credits,
  open,
  needs,
  selectProjects,
}: {
  needs: PurchaseNeeds;
  selectProjects?: SelectProjects;
  sales: SaleShortlistResult | undefined;
  unavailable: boolean;
  credits: Credits;
  open: OpenShortlist;
}) {
  const [uncharged, setUncharged] = useState(false);
  return (
    <SalesPage sales={sales}>
      {(uncharged || unavailable) && (
        <ErrorNotice>
          {uncharged ? homesNotLoadedUncharged : homesNotLoaded}
        </ErrorNotice>
      )}
      {!sales && !unavailable && (
        <Offer credits={credits} open={open} onHomesMissing={setUncharged} />
      )}
      {sales && <SaleResult {...sales} sourcesInBand />}
      {selectProjects && (
        <ProjectsHere
          needs={needs}
          selectProjects={selectProjects}
          homesRate={sales?.rate}
        />
      )}
      <ChangeNeeds />
    </SalesPage>
  );
}
