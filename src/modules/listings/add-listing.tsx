"use client";

import { useState, useSyncExternalStore } from "react";
import type { Stored } from "@/lib/browser-storage";
import { factRows } from "./fact-rows";
import { ListingFacts } from "./listing-facts";
import { PasteForm, type Reader } from "./paste-form";
import { SavedListings } from "./saved-listings";
import type { Listing } from "./schema";
import {
  forgetStoredListings,
  listingsIn,
  parseStoredListings,
  readStoredListings,
  storeListing,
} from "./storage";

const subscribeToNothing = () => () => {};
const primary =
  "bg-foreground text-background w-full rounded px-4 py-3 font-semibold disabled:opacity-60";
const secondary = "w-full py-2 underline disabled:opacity-60";

export type AccountListings = {
  listings: Listing[];
  save: (listings: Listing[]) => Promise<void>;
};

type Notice = "saved" | "not_saved" | "browser_blocked";

const notices: Record<Notice, string> = {
  saved: "Guardado.",
  not_saved: "No pudimos guardar. Inténtalo de nuevo.",
  browser_blocked: "Tu navegador no permite guardar.",
};

function Workspace({
  stored,
  account,
  reader,
}: {
  stored: Stored<Listing[]>;
  account?: AccountListings;
  reader: Reader;
}) {
  const [inBrowser, setInBrowser] = useState(listingsIn(stored));
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<Listing>();
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>();

  async function keepInAccount(
    listings: Listing[],
    save: AccountListings["save"],
  ): Promise<boolean> {
    setSaving(true);
    try {
      await save(listings);
      setNotice("saved");
      return true;
    } catch (error) {
      console.warn("Listings cannot be saved to the account", error);
      setNotice("not_saved");
      return false;
    } finally {
      setSaving(false);
    }
  }

  function keepInBrowser(listing: Listing): boolean {
    const listings = storeListing(listing);
    setNotice(listings ? "saved" : "browser_blocked");
    if (listings) setInBrowser(listings);
    return listings !== undefined;
  }

  async function saveDraft(listing: Listing) {
    const kept = account
      ? await keepInAccount([listing], account.save)
      : keepInBrowser(listing);
    if (!kept) return;
    setText("");
    setDraft(undefined);
  }

  async function moveToAccount(save: AccountListings["save"]) {
    const listings = listingsIn(parseStoredListings(readStoredListings()));
    if (!(await keepInAccount(listings, save))) return;
    forgetStoredListings();
    setInBrowser([]);
  }

  const message = notice && (
    <p role={notice === "saved" ? "status" : "alert"}>{notices[notice]}</p>
  );

  if (draft) {
    return (
      <section aria-label="Datos del aviso" className="space-y-4">
        <p role="status">Revisa y guarda.</p>
        <ListingFacts rows={factRows(draft.facts)} url={draft.source.url} />
        {message}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => saveDraft(draft)}
            className={primary}
          >
            Guardar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setNotice(undefined);
              setDraft(undefined);
            }}
            className={secondary}
          >
            Cambiar el texto
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-8">
      <PasteForm
        reader={reader}
        text={text}
        onText={(value) => {
          setNotice(undefined);
          setText(value);
        }}
        onRead={(listing) => {
          setNotice(undefined);
          setDraft(listing);
        }}
      />
      {stored.status === "unreadable" && (
        <p role="alert">No pudimos leer los avisos de este navegador.</p>
      )}
      {message}
      <SavedListings
        listings={account ? account.listings : inBrowser}
        place={
          account ? "En tu cuenta. Solo tú los ves." : "Solo en este navegador."
        }
      />
      {account && inBrowser.length > 0 && (
        <button
          type="button"
          disabled={saving}
          onClick={() => moveToAccount(account.save)}
          className={secondary}
        >
          Pasar a tu cuenta los avisos de este navegador ({inBrowser.length})
        </button>
      )}
    </div>
  );
}

export function AddListing({
  account,
  reader,
}: {
  account?: AccountListings;
  reader: Reader;
}) {
  const stored = useSyncExternalStore(
    subscribeToNothing,
    readStoredListings,
    () => undefined,
  );
  if (stored === undefined) return <p role="status">Cargando…</p>;
  return (
    <Workspace
      stored={parseStoredListings(stored)}
      account={account}
      reader={reader}
    />
  );
}
