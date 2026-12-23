"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { useDistricts } from "@/modules/districts/use-districts";
import {
  BudgetField,
  ColumnHeadings,
  DistrictsField,
  FeatureFields,
  MinimumField,
} from "./need-fields";
import { NeedsSummary } from "./needs-summary";
import { readNeedsForm } from "./read-needs-form";
import type { Needs } from "./schema";
import {
  forgetStoredNeeds,
  parseStoredNeeds,
  readStoredText,
  storeNeeds,
  type StoredNeeds,
} from "./storage";

const subscribeToNothing = () => () => {};

/** A signed-in renter's search, kept in their account instead of the browser. */
export type AccountSearch = {
  stored: StoredNeeds;
  save: (needs: Needs) => Promise<void>;
};

function savedNeeds(stored: StoredNeeds): Needs | undefined {
  return stored.status === "saved" ? stored.needs : undefined;
}

function Editor({
  initial,
  draft,
  saveToAccount,
}: {
  initial: StoredNeeds;
  /** Needs typed before signing in, offered to an account with none. */
  draft?: Needs;
  saveToAccount?: AccountSearch["save"];
}) {
  const [saved, setSaved] = useState(savedNeeds(initial));
  const [editing, setEditing] = useState(!saved);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const districts = useDistricts();
  const entries = saved ?? draft;

  function showSaved(needs: Needs) {
    setErrors([]);
    setSaved(needs);
    setEditing(false);
  }

  async function keepInAccount(needs: Needs, save: AccountSearch["save"]) {
    setSaving(true);
    try {
      await save(needs);
      forgetStoredNeeds();
      showSaved(needs);
    } catch (error) {
      console.warn("Needs cannot be saved to the account", error);
      setErrors(["No pudimos guardar. Inténtalo de nuevo."]);
    } finally {
      setSaving(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = readNeedsForm(new FormData(event.currentTarget));
    if (!result.ok) return setErrors(result.errors);
    if (saveToAccount) return void keepInAccount(result.needs, saveToAccount);
    if (!storeNeeds(result.needs))
      return setErrors(["Tu navegador no permite guardar."]);
    showSaved(result.needs);
  }

  if (saved && !editing) {
    return (
      <NeedsSummary
        needs={saved}
        districts={districts.status === "ready" ? districts.districts : []}
        inAccount={saveToAccount !== undefined}
        onEdit={() => setEditing(true)}
      />
    );
  }

  return (
    <form onSubmit={save} noValidate className="space-y-4">
      {initial.status === "unreadable" && !saved && (
        <p role="alert">No pudimos leer lo guardado. Llénalo de nuevo.</p>
      )}
      <div className="divide-y divide-current/15">
        <ColumnHeadings />
        <BudgetField budget={entries?.budget} />
        <DistrictsField state={districts} districts={entries?.districts} />
        <MinimumField
          name="bedrooms"
          label="Dormitorios"
          need={entries?.bedrooms}
        />
        <MinimumField name="areaM2" label="Área (m²)" need={entries?.areaM2} />
        <FeatureFields needs={entries} />
      </div>
      {errors.length > 0 && (
        <ul role="alert" className="list-disc pl-5">
          {errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      )}
      <button
        type="submit"
        disabled={saving}
        className="bg-foreground text-background w-full rounded px-4 py-3 font-semibold disabled:opacity-60"
      >
        Guardar
      </button>
    </form>
  );
}

export function NeedsForm({ account }: { account?: AccountSearch }) {
  const stored = useSyncExternalStore(
    subscribeToNothing,
    readStoredText,
    () => undefined,
  );
  if (stored === undefined) return <p role="status">Cargando…</p>;
  const inBrowser = parseStoredNeeds(stored);
  if (!account) return <Editor initial={inBrowser} />;
  return (
    <Editor
      initial={account.stored}
      draft={savedNeeds(inBrowser)}
      saveToAccount={account.save}
    />
  );
}
