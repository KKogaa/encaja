import type { Metadata } from "next";
import { connection } from "next/server";
import { Page, PageTitle } from "@/components/page";
import {
  removeHomeAction,
  undoRemoveAction,
} from "@/modules/saved-homes/actions";
import { getSavedHomes } from "@/modules/saved-homes/data";
import { SavedList } from "@/modules/saved-homes/saved-list";
import { optionalUser } from "@/server/auth";
import { SignedOut } from "@/server/auth/signed-out";

export const metadata: Metadata = { title: "Tus guardados · encaja" };

export default async function SavedHomesPage() {
  await connection();
  const user = await optionalUser();

  return (
    <Page title={<PageTitle>Tus guardados</PageTitle>}>
      {user ? (
        <SavedList
          initialHomes={await getSavedHomes(user.id)}
          remove={removeHomeAction}
          undo={undoRemoveAction}
        />
      ) : (
        <SignedOut invitation="Ingresa para ver tus guardados." />
      )}
    </Page>
  );
}
