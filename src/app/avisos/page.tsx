import type { Metadata } from "next";
import { connection } from "next/server";
import { listDistricts } from "@/modules/districts/data";
import {
  correctListingAction,
  mergeListingAction,
  readListingAction,
  saveListingsAction,
} from "@/modules/listings/actions";
import { AddListing } from "@/modules/listings/add-listing";
import { getOwnListings } from "@/modules/listings/data";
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
  };
  const districts = (await listDistricts()).map(({ name }) => name);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-6 py-8">
      <h1 className="text-3xl font-semibold">Agrega un aviso</h1>
      <AddListing
        key={user?.id}
        districts={districts}
        account={account ?? undefined}
        reader={{
          read: readListingAction,
          maxTextLength: readingConfig().maxListingLength,
        }}
      />
    </main>
  );
}
