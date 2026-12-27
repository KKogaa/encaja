"use client";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { TextButton } from "@/components/link";
import { ErrorNotice } from "@/components/notice";

import { useState, useSyncExternalStore } from "react";
import type { Stored, StoredText } from "@/lib/browser-storage";
import { RentOnlyNotice } from "@/modules/needs/rent-only-notice";
import { isPurchase } from "@/modules/needs/schema";
import { parseStoredNeeds } from "@/modules/needs/storage";
import { useStoredText } from "@/modules/needs/use-stored-text";
import { readStoredVisits, visitsIn } from "@/modules/visits/storage";
import { correctFacts, typedListing } from "./correct-facts";
import { DuplicateQuestion } from "./duplicate-question";
import { duplicatePosition, mergeListings } from "./duplicates";
import { actionsClass, FactsForm } from "./facts-form";
import type { Problem } from "./form-values";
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
  type Merge,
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
  merge: (merge: Merge) => Promise<boolean>;
};

type Target = { position: number; listing: Listing; id?: string };
type Editing = "new" | "draft" | Target;

function refusal(listing: Listing): Problem | undefined {
  const issue = listingSchema.safeParse(listing).error?.issues[0];
  return (
    issue && {
      problem: issue.message,
      field: issue.path[1] as Problem["field"],
    }
  );
}

type Notice =
  | "saved"
  | "merged"
  | "not_saved"
  | "browser_blocked"
  | "changed"
  | "not_merged";

const notices: Record<Notice, string> = {
  saved: "Guardado.",
  merged: "Unidos en un solo aviso.",
  not_saved: "No pudimos guardar. Inténtalo de nuevo.",
  browser_blocked: "Tu navegador no permite guardar.",
  changed: "Este aviso cambió en otra pestaña. Vuelve a corregirlo.",
  not_merged: "El aviso guardado cambió. Revisa y vuelve a intentarlo.",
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
  const listings = account ? account.listings : inBrowser;
  const duplicate = draft && duplicatePosition(listings, draft);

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

  function discardDraft() {
    setText("");
    setDraft(undefined);
  }

  async function saveDraft(listing: Listing) {
    if (account) {
      if (!(await keepInAccount(() => account.save([listing])))) return;
    } else if (!keepInBrowser(listing)) return;
    discardDraft();
  }

  async function saveTyped(facts: Facts) {
    const listing = typedListing(facts);
    if (duplicatePosition(listings, listing) !== undefined) {
      setDraft(listing);
      return open();
    }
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

  async function replaceInAccount(
    replace: () => Promise<boolean>,
    refused: Notice,
  ) {
    let saved = false;
    const answered = await keepInAccount(async () => {
      saved = await replace();
    });
    if (answered && !saved) setNotice(refused);
    return { answered, saved };
  }

  async function saveCorrection(target: Target, facts: Facts) {
    const { id, listing } = target;
    const done =
      account && id
        ? (
            await replaceInAccount(
              () => account.correct({ id, before: listing.facts, facts }),
              "changed",
            )
          ).answered
        : correctInBrowser(target, facts);
    if (done) setEditing(undefined);
  }

  function mergeInBrowser(position: number, saved: Listing, added: Listing) {
    const after = mergeListings(saved, added);
    const outcome = replaceStoredListingIfUnchanged(position, saved, after);
    setInBrowser(listingsIn(parseStoredListings(readStoredListings())));
    const outcomes = {
      saved: "merged",
      changed: "not_merged",
      browser_blocked: "browser_blocked",
    } as const;
    setNotice(outcomes[outcome]);
    return outcome === "saved";
  }

  async function mergeInAccount(
    merge: AccountListings["merge"],
    { id, ...before }: SavedListing,
    added: Listing,
  ) {
    const { saved } = await replaceInAccount(
      () => merge({ id, before, added }),
      "not_merged",
    );
    if (saved) setNotice("merged");
    return saved;
  }

  async function mergeDraft(position: number, added: Listing) {
    const inAccount = account?.listings[position];
    const saved = inBrowser[position];
    const done =
      account && inAccount
        ? await mergeInAccount(account.merge, inAccount, added)
        : saved && mergeInBrowser(position, saved, added);
    if (done) discardDraft();
  }

  function closeDraft() {
    setNotice(undefined);
    setDraft(undefined);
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

  const succeeded = notice === "saved" || notice === "merged";
  const message =
    notice &&
    (succeeded ? (
      <p role="status">{notices[notice]}</p>
    ) : (
      <ErrorNotice>{notices[notice]}</ErrorNotice>
    ));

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
    const match = duplicate === undefined ? undefined : listings[duplicate];
    return (
      <section aria-label="Datos del aviso" className="space-y-4">
        {match ? (
          <DuplicateQuestion saved={match} />
        ) : (
          <p role="status">Revisa y guarda.</p>
        )}
        {match && <h2>El nuevo</h2>}
        <Card className="py-2 md:py-3">
          <ListingFacts
            rows={factRows(draft.facts)}
            url={draft.source.url}
            note={providedNote(draft)}
          />
        </Card>
        {message}
        <div className="space-y-2">
          <div className={actionsClass}>
            {duplicate !== undefined && (
              <Button
                type="button"
                disabled={saving}
                onClick={() => mergeDraft(duplicate, draft)}
              >
                Unir en uno solo
              </Button>
            )}
            <Button
              type="button"
              kind={match ? "secondary" : "primary"}
              disabled={saving}
              onClick={() => saveDraft(draft)}
            >
              {match ? "Guardar los dos" : "Guardar"}
            </Button>
            {draft.source.kind === "manual" && (
              <Button
                type="button"
                kind="secondary"
                compact
                disabled={saving}
                onClick={closeDraft}
                className="w-full md:w-auto"
              >
                Cancelar
              </Button>
            )}
          </div>
          <div className="flex flex-col items-start gap-1 md:flex-row md:items-center md:gap-6">
            <TextButton
              type="button"
              disabled={saving}
              onClick={() => open("draft")}
            >
              Corregir datos
            </TextButton>
            {draft.source.kind !== "manual" && (
              <TextButton type="button" disabled={saving} onClick={closeDraft}>
                Cambiar el texto
              </TextButton>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2">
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
        <TextButton type="button" onClick={() => open("new")}>
          ¿Sin texto? Llénalo a mano
        </TextButton>
      </div>
      {stored.status === "unreadable" && (
        <ErrorNotice>No pudimos leer los avisos de este navegador.</ErrorNotice>
      )}
      {message}
      <SavedListings
        listings={listings}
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
        <TextButton
          type="button"
          disabled={saving}
          onClick={() => moveToAccount(account.save)}
        >
          Pasar a tu cuenta los avisos de este navegador ({inBrowser.length})
        </TextButton>
      )}
    </div>
  );
}

function searchesToBuy(inBrowser: StoredText | undefined): boolean {
  if (inBrowser === undefined) return false;
  const search = parseStoredNeeds(inBrowser);
  return search.status === "saved" && isPurchase(search.needs);
}

export function AddListing({
  account,
  buys,
  reader,
  districts,
}: {
  account?: AccountListings;
  /** Whether the account's saved search is to buy; visitors are read here. */
  buys?: boolean;
  reader: Reader;
  districts: string[];
}) {
  const inBrowser = useStoredText();
  const stored = useSyncExternalStore(
    subscribeToNothing,
    readStoredListings,
    () => undefined,
  );
  if (stored === undefined) return <p role="status">Cargando…</p>;
  if (account ? buys : searchesToBuy(inBrowser))
    return (
      <RentOnlyNotice
        title="Pegar avisos propios funciona por ahora solo para alquileres."
        detail="Para no mezclar precios de venta y alquiler, no procesamos este aviso ni cobramos nada."
        link={{
          href: "/necesidades?editar=1",
          label: "Cambiar a alquiler en necesidades",
        }}
      />
    );
  return (
    <Workspace
      stored={parseStoredListings(stored)}
      account={account}
      reader={reader}
      districts={districts}
    />
  );
}
