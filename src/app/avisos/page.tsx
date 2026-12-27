import { Page, PageTitle } from "@/components/page";
import type { Metadata } from "next";
import { connection } from "next/server";
import { listDistricts } from "@/modules/districts/data";
import {
  correctListingAction,
  correctSaleListingAction,
  mergeListingAction,
  readListingAction,
  saveListingsAction,
  saveSaleListingsAction,
} from "@/modules/listings/actions";
import { AddListing } from "@/modules/listings/add-listing";
import { getOwnListings, getOwnSaleListings } from "@/modules/listings/data";
import { getOwnNeeds } from "@/modules/needs/data";
import { isPurchase } from "@/modules/needs/schema";
import { readingConfig } from "@/server/ai/reading-config";
import { optionalUser } from "@/server/auth";

export const metadata: Metadata = { title: "Agrega un aviso · encaja" };

export default async function ListingsPage() {
  await connection();
  const user = await optionalUser();
  const account = user && {
    listings: await getOwnListings(user.id),
    save: saveListingsAction,
    correct: correctListingAction,
    merge: mergeListingAction,
    sales: {
      listings: await getOwnSaleListings(user.id),
      save: saveSaleListingsAction,
      correct: correctSaleListingAction,
    },
  };
  const search = user ? await getOwnNeeds(user.id) : undefined;
  const buys = search?.status === "saved" && isPurchase(search.needs);
  const districts = (await listDistricts()).map(({ name }) => name);

  return (
    <Page title={<PageTitle>Agrega un aviso</PageTitle>} overlap>
      <AddListing
        key={user?.id}
        districts={districts}
        account={account ?? undefined}
        accountBuys={buys}
        reader={{
          read: readListingAction,
          maxTextLength: readingConfig().maxListingLength,
        }}
      />
    </Page>
  );
}
