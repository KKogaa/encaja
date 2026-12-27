import { Page, PageTitle } from "@/components/page";
import type { Metadata } from "next";
import { connection } from "next/server";
import { AlertsLink } from "@/modules/alerts/alerts-link";
import { listDistricts } from "@/modules/districts/data";
import { latestExchangeRate } from "@/modules/exchange-rate/data";
import { isPurchase } from "@/modules/needs/schema";
import { adjustConfig } from "@/modules/shortlist/adjust-config";
import {
  adjustShortlistAction,
  explainShortlistAction,
  openShortlistAction,
  readAdjustmentAction,
  selectSalesAction,
  selectSharedAction,
} from "@/modules/shortlist/actions";
import { selectProjectsAction } from "@/modules/shortlist/project-actions";
import { getOwnShortlist } from "@/modules/shortlist/own-shortlist";
import { Shortlist } from "@/modules/shortlist/shortlist";
import { saveVisitAction } from "@/modules/visits/actions";
import { getOwnVisits } from "@/modules/visits/data";
import { optionalUser } from "@/server/auth";
import { readingConfig } from "@/server/ai/reading-config";

export const metadata: Metadata = { title: "Tus opciones · encaja" };

async function ownData(ownerId: string) {
  const [own, visits] = await Promise.all([
    getOwnShortlist(ownerId),
    getOwnVisits(ownerId),
  ]);
  return {
    ...own,
    saveNeeds: adjustShortlistAction,
    open: openShortlistAction,
    visits,
    saveVisit: saveVisitAction,
  };
}

export default async function ShortlistPage() {
  await connection();
  const user = await optionalUser();
  const [account, districts, rate] = await Promise.all([
    user ? ownData(user.id) : undefined,
    listDistricts(),
    latestExchangeRate(),
  ]);

  const buys =
    account?.needs.status === "saved" && isPurchase(account.needs.needs);

  return (
    <Page>
      <PageTitle>{buys ? "Tus opciones en venta" : "Tus opciones"}</PageTitle>
      {user && <AlertsLink ownerId={user.id} />}
      <Shortlist
        account={account}
        selectShared={selectSharedAction}
        selectSales={selectSalesAction}
        selectProjects={selectProjectsAction}
        districts={districts}
        rate={rate}
        explain={explainShortlistAction}
        adjuster={{
          read: readAdjustmentAction,
          maxTextLength: readingConfig().maxTextLength,
          ...adjustConfig(),
        }}
      />
    </Page>
  );
}
