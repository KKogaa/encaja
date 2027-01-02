import type { Metadata } from "next";
import { connection } from "next/server";
import { listDistricts } from "@/modules/districts/data";
import { latestExchangeRate } from "@/modules/exchange-rate/data";
import {
  removeHomeAction,
  saveHomeAction,
} from "@/modules/saved-homes/actions";
import { getSavedHomeIds } from "@/modules/saved-homes/data";
import { SavedHomesProvider } from "@/modules/saved-homes/saved-homes-provider";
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
  const [own, visits, savedIds] = await Promise.all([
    getOwnShortlist(ownerId),
    getOwnVisits(ownerId),
    getSavedHomeIds(ownerId),
  ]);
  return {
    account: {
      ...own,
      saveNeeds: adjustShortlistAction,
      open: openShortlistAction,
      visits,
      saveVisit: saveVisitAction,
    },
    savedIds,
  };
}

export default async function ShortlistPage() {
  await connection();
  const user = await optionalUser();
  const [own, districts, rate] = await Promise.all([
    user ? ownData(user.id) : undefined,
    listDistricts(),
    latestExchangeRate(),
  ]);

  const list = (
    <Shortlist
      account={own?.account}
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
  );

  if (!own) return list;

  return (
    <SavedHomesProvider
      initialIds={own.savedIds}
      save={saveHomeAction}
      remove={removeHomeAction}
    >
      {list}
    </SavedHomesProvider>
  );
}
