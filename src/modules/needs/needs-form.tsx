"use client";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Hint } from "@/components/field";
import { ErrorNotice } from "@/components/notice";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { includedChange, nextListCost } from "@/modules/credits/labels";
import type { Credits } from "@/modules/credits/schema";
import { useDistricts } from "@/modules/districts/use-districts";
import { DescribedNotes } from "./described-notes";
import { forgetDescribed, readDescribed } from "./described-storage";
import { TextLink } from "@/components/link";
import {
  BudgetField,
  ColumnHeadings,
  DistrictsField,
  FeatureFields,
  HomeKindField,
  MinimumField,
} from "./need-fields";
import { NeedsSummary } from "./needs-summary";
import { readNeedsForm, type FieldErrors } from "./read-needs-form";
import type { AskedKind, Needs } from "./schema";
import {
  forgetStoredNeeds,
  parseStoredNeeds,
  storeNeeds,
  type StoredNeeds,
} from "./storage";
import { useStoredText } from "./use-stored-text";

/** A signed-in renter's search, kept in their account instead of the browser. */
export type AccountSearch = {
  mark: string;
  stored: StoredNeeds;
  credits: Credits;
  save: (needs: Needs) => Promise<void>;
};

function savingCost(credits: Credits): string {
  const { freeRefinements } = credits;
  if (freeRefinements === 0)
    return `Guardar es gratis. ${nextListCost(credits)}`;
  return `Guardar es gratis. Ver la lista nueva usará ${includedChange(freeRefinements)} gratis.`;
}

function savedNeeds(stored: StoredNeeds): Needs | undefined {
  return stored.status === "saved" ? stored.needs : undefined;
}

function Editor({
  initial,
  draft,
  account,
  edit,
}: {
  initial: StoredNeeds;
  /** Needs typed before signing in, offered to an account with none. */
  draft?: Needs;
  account?: AccountSearch;
  edit: boolean;
}) {
  const [saved, setSaved] = useState(savedNeeds(initial));
  const [editing, setEditing] = useState(edit || !saved);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string>();
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    form.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
  }, [errors]);
  const [kept] = useState(() => readDescribed(account?.mark));
  const districts = useDistricts();
  const keptReading = edit && kept?.reading ? kept : undefined;
  const takesDescription =
    Boolean(keptReading) || (initial.status === "empty" && !saved && !draft);
  const described = keptReading ?? (takesDescription ? kept : undefined);
  const entries = keptReading
    ? keptReading.reading?.draft
    : (saved ?? draft ?? described?.reading?.draft);
  const [homeKind, setHomeKind] = useState<AskedKind>(
    entries?.homeKind ?? "whole_home",
  );
  const eitherHint =
    homeKind === "either" ? "Solo cuenta para depas enteros." : undefined;

  function showSaved(needs: Needs) {
    forgetDescribed(account?.mark);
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
    if (account) return void keepInAccount(result.needs, account.save);
    if (!storeNeeds(result.needs))
      return setFailure("Tu navegador no permite guardar.");
    showSaved(result.needs);
  }

  if (saved && !editing) {
    return (
      <NeedsSummary
        needs={saved}
        districts={districts.status === "ready" ? districts.districts : []}
        inAccount={account !== undefined}
        onEdit={() => setEditing(true)}
      />
    );
  }

  return (
    <form ref={form} onSubmit={save} noValidate className="space-y-4">
      {described && <DescribedNotes {...described} />}
      {takesDescription && !described && !saved && (
        <TextLink href="/" layout="standalone">
          Descríbelo con tus palabras
        </TextLink>
      )}
      {initial.status === "unreadable" && !saved && (
        <ErrorNotice>
          No pudimos leer lo guardado. Llénalo de nuevo.
        </ErrorNotice>
      )}
      <Card className="divide-y divide-line">
        <HomeKindField value={homeKind} onChange={setHomeKind} />
        <ColumnHeadings />
        <BudgetField budget={entries?.budget} error={errors.budget} />
        <DistrictsField
          state={districts}
          districts={entries?.districts}
          error={errors.districts}
        />
        {homeKind !== "room" && (
          <MinimumField
            name="bedrooms"
            label="Dormitorios"
            need={entries?.bedrooms}
            hint={eitherHint}
            error={errors.bedrooms}
          />
        )}
        {homeKind !== "room" && (
          <MinimumField
            name="areaM2"
            label="Área (m²)"
            need={entries?.areaM2}
            hint={
              homeKind === "either"
                ? "No se usa si buscas cualquiera."
                : undefined
            }
            error={errors.areaM2}
          />
        )}
        <FeatureFields needs={entries} />
      </Card>
      {failure && <ErrorNotice>{failure}</ErrorNotice>}
      <Button type="submit" disabled={saving}>
        {saving ? "Guardando…" : "Guardar"}
      </Button>
      {account && <Hint>{savingCost(account.credits)}</Hint>}
    </form>
  );
}

export function NeedsForm({
  account,
  edit = false,
}: {
  account?: AccountSearch;
  edit?: boolean;
}) {
  const stored = useStoredText();
  if (stored === undefined) return <p role="status">Cargando…</p>;
  const inBrowser = parseStoredNeeds(stored);
  if (!account) return <Editor initial={inBrowser} edit={edit} />;
  const onlyCopyUnreadable =
    account.stored.status === "empty" && inBrowser.status === "unreadable";
  return (
    <Editor
      initial={onlyCopyUnreadable ? inBrowser : account.stored}
      draft={savedNeeds(inBrowser)}
      account={account}
      edit={edit}
    />
  );
}
