import type { Metadata } from "next";
import { connection } from "next/server";
import { AlertsLink } from "@/modules/alerts/alerts-link";
import { listDistricts } from "@/modules/districts/data";
import { latestExchangeRate } from "@/modules/exchange-rate/data";
import { getActiveSharedListings } from "@/modules/shared-listings/data";
import { adjustConfig } from "@/modules/shortlist/adjust-config";
import {
  adjustShortlistAction,
  explainShortlistAction,
  openShortlistAction,
  readAdjustmentAction,
} from "@/modules/shortlist/actions";
import { getOwnShortlist } from "@/modules/shortlist/own-shortlist";
import { sharedHome } from "@/modules/shortlist/shared-home";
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
  const [account, shared, districts, rate] = await Promise.all([
    user ? ownData(user.id) : undefined,
    user ? [] : getActiveSharedListings(),
    listDistricts(),
    latestExchangeRate(),
  ]);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-6 py-8">
      <h1 className="text-3xl font-semibold">Tus opciones</h1>
      {user && <AlertsLink ownerId={user.id} />}
      <Shortlist
        account={account}
        shared={shared.map(sharedHome)}
        districts={districts}
        rate={rate}
        explain={explainShortlistAction}
        adjuster={{
          read: readAdjustmentAction,
          maxTextLength: readingConfig().maxTextLength,
          ...adjustConfig(),
        }}
      />
    </main>
  );
}
