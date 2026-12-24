import { Page, PageTitle } from "@/components/page";
import type { Metadata } from "next";
import { connection } from "next/server";
import { compareAction } from "@/modules/comparison/actions";
import { Comparison } from "@/modules/comparison/comparison";
import { getCredits } from "@/modules/credits/data";
import { listDistricts } from "@/modules/districts/data";
import { latestExchangeRate } from "@/modules/exchange-rate/data";
import { getOwnListings } from "@/modules/listings/data";
import { getOwnNeeds } from "@/modules/needs/data";
import { optionalUser } from "@/server/auth";

export const metadata: Metadata = { title: "Compara · encaja" };

async function ownData(ownerId: string) {
  const [needs, listings, credits] = await Promise.all([
    getOwnNeeds(ownerId),
    getOwnListings(ownerId),
    getCredits(ownerId, "comparison"),
  ]);
  return { needs, listings, credits, compare: compareAction };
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
    <Page>
      <PageTitle>Compara</PageTitle>
      <Comparison account={account} districts={districts} rate={rate} />
    </Page>
  );
}
