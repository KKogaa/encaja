"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/button";
import { TextLink } from "@/components/link";
import { ErrorNotice } from "@/components/notice";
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
import { SaleResult } from "./sale-result";
import type { SaleShortlistResult } from "./sale-schema";

export type SelectSales = (
  needs: PurchaseNeeds,
  pasted: SaleListing[],
) => Promise<SalesSelection>;

function ChangeNeeds() {
  return (
    <TextLink href="/necesidades" layout="centered">
      Cambiar lo que necesito
    </TextLink>
  );
}

function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="space-y-2.5">
      <ErrorNotice>No pudimos cargar tus opciones.</ErrorNotice>
      <Button type="button" onClick={onRetry}>
        Reintentar
      </Button>
    </div>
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

  if (failed) return <LoadFailed onRetry={retry} />;
  if (!selection) return <LoadingHomes />;
  if (selection.salesUnavailable || !selection.sales)
    return (
      <div className="space-y-2.5">
        <ErrorNotice>{homesNotLoaded}</ErrorNotice>
        <Button type="button" onClick={retry}>
          Reintentar
        </Button>
        <ChangeNeeds />
      </div>
    );
  return (
    <div className="space-y-3.5">
      <SaleResult {...selection.sales} />
      {selectProjects && (
        <ProjectsHere
          needs={asked}
          selectProjects={selectProjects}
          homesRate={selection.sales.rate}
        />
      )}
      <ChangeNeeds />
    </div>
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
    <div className="space-y-3.5">
      {(uncharged || unavailable) && (
        <ErrorNotice>
          {uncharged ? homesNotLoadedUncharged : homesNotLoaded}
        </ErrorNotice>
      )}
      {!sales && !unavailable && (
        <Offer credits={credits} open={open} onHomesMissing={setUncharged} />
      )}
      {sales && <SaleResult {...sales} />}
      {selectProjects && (
        <ProjectsHere
          needs={needs}
          selectProjects={selectProjects}
          homesRate={sales?.rate}
        />
      )}
      <ChangeNeeds />
    </div>
  );
}
