import type { Metadata } from "next";
import { connection } from "next/server";
import { Page, PageTitle } from "@/components/page";
import { listDistricts } from "@/modules/districts/data";
import {
  moveSavedHomesAction,
  readSavedHomesAction,
  removeHomeAction,
  undoRemoveAction,
} from "@/modules/saved-homes/actions";
import {
  BrowserOnlyNote,
  BrowserSavedList,
} from "@/modules/saved-homes/browser-saved-list";
import { getSavedHomes } from "@/modules/saved-homes/data";
import { MoveFromBrowser } from "@/modules/saved-homes/move-from-browser";
import { SavedList } from "@/modules/saved-homes/saved-list";
import { optionalUser } from "@/server/auth";
import { isClerkConfigured } from "@/server/auth/config";

export const metadata: Metadata = { title: "Tus guardados · encaja" };

async function SignedOutPage() {
  const canSignIn = isClerkConfigured();
  return (
    <Page
      title={
        <>
          <PageTitle>Tus guardados</PageTitle>
          <BrowserOnlyNote canSignIn={canSignIn} />
        </>
      }
    >
      <BrowserSavedList
        read={readSavedHomesAction}
        districts={await listDistricts()}
        canSignIn={canSignIn}
      />
    </Page>
  );
}

export default async function SavedHomesPage() {
  await connection();
  const user = await optionalUser();
  if (!user) return SignedOutPage();

  const homes = await getSavedHomes(user.id);
  return (
    <Page title={<PageTitle>Tus guardados</PageTitle>}>
      <MoveFromBrowser
        move={moveSavedHomesAction}
        isAccountEmpty={homes.length === 0}
      >
        <SavedList
          initialHomes={homes}
          remove={removeHomeAction}
          undo={undoRemoveAction}
        />
      </MoveFromBrowser>
    </Page>
  );
}
