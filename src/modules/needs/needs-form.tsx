"use client";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { ErrorNotice } from "@/components/notice";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { useDistricts } from "@/modules/districts/use-districts";
import { DescribeNeeds, type Described, type Reader } from "./describe-needs";
import { DescribedNotes } from "./described-notes";
import {
  BudgetField,
  ColumnHeadings,
  DistrictsField,
  FeatureFields,
  MinimumField,
} from "./need-fields";
import { NeedsSummary } from "./needs-summary";
import { readNeedsForm, type FieldErrors } from "./read-needs-form";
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
  reader,
}: {
  initial: StoredNeeds;
  /** Needs typed before signing in, offered to an account with none. */
  draft?: Needs;
  saveToAccount?: AccountSearch["save"];
  reader?: Reader;
}) {
  const [saved, setSaved] = useState(savedNeeds(initial));
  const [editing, setEditing] = useState(!saved);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string>();
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    form.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
  }, [errors]);
  const [described, setDescribed] = useState<Described>();
  const districts = useDistricts();
  const entries = saved ?? draft ?? described?.reading?.draft;
  // Only an empty search is described, so a reading never replaces a saved need.
  const describeWith =
    initial.status === "empty" && !saved && !draft && !described
      ? reader
      : undefined;

  function showSaved(needs: Needs) {
    setErrors({});
    setFailure(undefined);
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
      setFailure("No pudimos guardar. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = readNeedsForm(new FormData(event.currentTarget));
    setFailure(undefined);
    setErrors(result.ok ? {} : result.errors);
    if (!result.ok) return;
    if (saveToAccount) return void keepInAccount(result.needs, saveToAccount);
    if (!storeNeeds(result.needs))
      return setFailure("Tu navegador no permite guardar.");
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

  if (describeWith)
    return <DescribeNeeds reader={describeWith} onDone={setDescribed} />;

  return (
    <form ref={form} onSubmit={save} noValidate className="space-y-4">
      {described && !saved && <DescribedNotes {...described} />}
      {initial.status === "unreadable" && !saved && (
        <ErrorNotice>
          No pudimos leer lo guardado. Llénalo de nuevo.
        </ErrorNotice>
      )}
      <Card className="divide-y divide-line">
        <ColumnHeadings />
        <BudgetField budget={entries?.budget} error={errors.budget} />
        <DistrictsField
          state={districts}
          districts={entries?.districts}
          error={errors.districts}
        />
        <MinimumField
          name="bedrooms"
          label="Dormitorios"
          need={entries?.bedrooms}
          error={errors.bedrooms}
        />
        <MinimumField
          name="areaM2"
          label="Área (m²)"
          need={entries?.areaM2}
          error={errors.areaM2}
        />
        <FeatureFields needs={entries} />
      </Card>
      {failure && <ErrorNotice>{failure}</ErrorNotice>}
      <Button type="submit" disabled={saving}>
        {saving ? "Guardando…" : "Guardar"}
      </Button>
    </form>
  );
}

export function NeedsForm({
  account,
  reader,
}: {
  account?: AccountSearch;
  /** Reads a description in the renter's words; without it there is only the form. */
  reader?: Reader;
}) {
  const stored = useSyncExternalStore(
    subscribeToNothing,
    readStoredText,
    () => undefined,
  );
  if (stored === undefined) return <p role="status">Cargando…</p>;
  const inBrowser = parseStoredNeeds(stored);
  if (!account) return <Editor initial={inBrowser} reader={reader} />;
  return (
    <Editor
      initial={account.stored}
      draft={savedNeeds(inBrowser)}
      saveToAccount={account.save}
      reader={reader}
    />
  );
}
