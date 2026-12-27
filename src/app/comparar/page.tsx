import { Page, PageTitle } from "@/components/page";
import type { Metadata } from "next";
import { connection } from "next/server";
import { compareAction } from "@/modules/comparison/actions";
import { Comparison } from "@/modules/comparison/comparison";
import { getOwnComparison } from "@/modules/comparison/own-comparison";
import { listDistricts } from "@/modules/districts/data";
import { latestExchangeRate } from "@/modules/exchange-rate/data";
import {
  selectSalesAction,
  selectSharedAction,
} from "@/modules/shortlist/actions";
import { optionalUser } from "@/server/auth";

export const metadata: Metadata = { title: "Compara · encaja" };

async function ownData(ownerId: string) {
  return { ...(await getOwnComparison(ownerId)), compare: compareAction };
}

export default async function ComparePage() {
  await connection();
  const user = await optionalUser();
  const [account, districts, rate] = await Promise.all([
    user ? ownData(user.id) : undefined,
    listDistricts(),
    latestExchangeRate(),
  ]);

  return (
    <Page title={<PageTitle>Compara</PageTitle>}>
      <Comparison
        account={account}
        selectShared={account ? undefined : selectSharedAction}
        selectSales={account ? undefined : selectSalesAction}
        districts={districts}
        rate={rate}
      />
    </Page>
  );
}
