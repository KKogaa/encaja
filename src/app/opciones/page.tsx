import type { Metadata } from "next";
import { connection } from "next/server";
import { listDistricts } from "@/modules/districts/data";
import { latestExchangeRate } from "@/modules/exchange-rate/data";
import { getSavedHomeIds } from "@/modules/saved-homes/data";
import { WithSavedHomes } from "@/modules/saved-homes/with-saved-homes";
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

  return (
    <WithSavedHomes accountIds={own?.savedIds} districts={districts}>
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
    </WithSavedHomes>
  );
}
