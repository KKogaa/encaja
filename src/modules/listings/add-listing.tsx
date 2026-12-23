"use client";

import { useState, useSyncExternalStore } from "react";
import type { Stored } from "@/lib/browser-storage";
import { readStoredVisits, visitsIn } from "@/modules/visits/storage";
import { correctFacts, typedListing } from "./correct-facts";
import { FactsForm, primary, secondary } from "./facts-form";
import { factRows, providedNote } from "./fact-rows";
import { ListingFacts } from "./listing-facts";
import { PasteForm, type Reader } from "./paste-form";
import { SavedListings } from "./saved-listings";
import {
  listingSchema,
  type Correction,
  type Facts,
  type Listing,
  type ListingToSave,
  type SavedListing,
} from "./schema";
import {
  forgetStoredListings,
  listingsIn,
  parseStoredListings,
  readStoredListings,
  replaceStoredListingIfUnchanged,
  storeListing,
} from "./storage";

const subscribeToNothing = () => () => {};

export type AccountListings = {
  listings: SavedListing[];
  save: (listings: ListingToSave[]) => Promise<void>;
  correct: (correction: Correction) => Promise<boolean>;
};

type Target = { position: number; listing: Listing; id?: string };
type Editing = "new" | "draft" | Target;

function refusal(listing: Listing): string | undefined {
  return listingSchema.safeParse(listing).error?.issues[0]?.message;
}

type Notice = "saved" | "not_saved" | "browser_blocked" | "changed";

const notices: Record<Notice, string> = {
  saved: "Guardado.",
  not_saved: "No pudimos guardar. Inténtalo de nuevo.",
  browser_blocked: "Tu navegador no permite guardar.",
  changed: "Este aviso cambió en otra pestaña. Vuelve a corregirlo.",
};

function Workspace({
  stored,
  account,
  reader,
  districts,
}: {
  stored: Stored<Listing[]>;
  account?: AccountListings;
  reader: Reader;
  districts: string[];
}) {
  const [inBrowser, setInBrowser] = useState(listingsIn(stored));
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<Listing>();
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>();
  const [editing, setEditing] = useState<Editing>();

  async function keepInAccount(save: () => Promise<void>): Promise<boolean> {
    setSaving(true);
    try {
      await save();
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
    if (account) {
      if (!(await keepInAccount(() => account.save([listing])))) return;
    } else if (!keepInBrowser(listing)) return;
    setText("");
    setDraft(undefined);
  }

  async function saveTyped(facts: Facts) {
    const listing = typedListing(facts);
    if (account) {
      if (!(await keepInAccount(() => account.save([listing])))) return;
    } else if (!keepInBrowser(listing)) return;
    setEditing(undefined);
  }

  function correctInBrowser({ position, listing }: Target, facts: Facts) {
    const after = correctFacts(listing, facts);
    const outcome = replaceStoredListingIfUnchanged(position, listing, after);
    setInBrowser(listingsIn(parseStoredListings(readStoredListings())));
    setNotice(outcome);
    return outcome !== "browser_blocked";
  }

  async function correctInAccount(
    correct: AccountListings["correct"],
    correction: Correction,
  ) {
    let saved = false;
    const answered = await keepInAccount(async () => {
      saved = await correct(correction);
    });
    if (answered && !saved) setNotice("changed");
    return answered;
  }

  async function saveCorrection(target: Target, facts: Facts) {
    const { id, listing } = target;
    const done =
      account && id
        ? await correctInAccount(account.correct, {
            id,
            before: listing.facts,
            facts,
          })
        : correctInBrowser(target, facts);
    if (done) setEditing(undefined);
  }

  function open(next?: Editing) {
    setNotice(undefined);
    setEditing(next);
  }

  async function moveToAccount(save: AccountListings["save"]) {
    const listings = listingsIn(parseStoredListings(readStoredListings()));
    const visits = visitsIn(readStoredVisits());
    const answered = listings.map((listing, position) => ({
      ...listing,
      visit: visits[position],
    }));
    if (!(await keepInAccount(() => save(answered)))) return;
    forgetStoredListings();
    setInBrowser([]);
  }

  const message = notice && (
    <p role={notice === "saved" ? "status" : "alert"}>{notices[notice]}</p>
  );

  const form = {
    districts,
    saving,
    message,
    onCancel: () => open(),
  };

  if (editing === "new") {
    return (
      <section aria-label="Datos del aviso">
        <FactsForm
          {...form}
          submitLabel="Guardar"
          check={(facts) => refusal(typedListing(facts))}
          onSubmit={saveTyped}
        />
      </section>
    );
  }

  if (editing === "draft" && draft) {
    return (
      <section aria-label="Datos del aviso">
        <FactsForm
          {...form}
          initial={draft.facts}
          submitLabel="Listo"
          check={(facts) => refusal(correctFacts(draft, facts))}
          onSubmit={(facts) => {
            setDraft(correctFacts(draft, facts));
            open();
          }}
        />
      </section>
    );
  }

  if (typeof editing === "object") {
    const { listing } = editing;
    return (
      <section aria-label="Datos del aviso">
        <FactsForm
          {...form}
          initial={listing.facts}
          submitLabel="Guardar"
          check={(facts) => refusal(correctFacts(listing, facts))}
          onSubmit={(facts) => saveCorrection(editing, facts)}
        />
      </section>
    );
  }

  if (draft) {
    return (
      <section aria-label="Datos del aviso" className="space-y-4">
        <p role="status">Revisa y guarda.</p>
        <ListingFacts
          rows={factRows(draft.facts)}
          url={draft.source.url}
          note={providedNote(draft)}
        />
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
            onClick={() => open("draft")}
            className={secondary}
          >
            Corregir datos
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
      <button type="button" onClick={() => open("new")} className={secondary}>
        ¿Sin texto? Llénalo a mano
      </button>
      {stored.status === "unreadable" && (
        <p role="alert">No pudimos leer los avisos de este navegador.</p>
      )}
      {message}
      <SavedListings
        listings={account ? account.listings : inBrowser}
        onCorrect={(position) => {
          const saved = account?.listings[position];
          const listing = saved ?? inBrowser[position];
          if (listing) open({ position, listing, id: saved?.id });
        }}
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
  districts,
}: {
  account?: AccountListings;
  reader: Reader;
  districts: string[];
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
      districts={districts}
    />
  );
}
