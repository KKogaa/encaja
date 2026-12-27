"use client";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Hint } from "@/components/field";
import { StickyBar } from "@/components/sticky-bar";
import { ErrorNotice, WaitNotice } from "@/components/notice";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { includedChange, nextListCost } from "@/modules/credits/labels";
import type { Credits } from "@/modules/credits/schema";
import { useDistricts } from "@/modules/districts/use-districts";
import { DescribedNotes } from "./described-notes";
import { forgetDescribed, readDescribed } from "./described-storage";
import { TextLink } from "@/components/link";
import {
  BudgetField,
  DistrictsField,
  FeatureFields,
  HomeKindField,
  MinimumField,
  OperationField,
} from "./need-fields";
import { NeedsSummary } from "./needs-summary";
import { readNeedsForm, type FieldErrors } from "./read-needs-form";
import type { DraftNeeds } from "./reading";
import {
  operationOf,
  type AskedKind,
  type Needs,
  type Operation,
  type SearchNeeds,
} from "./schema";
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
  save: (needs: SearchNeeds) => Promise<void>;
};

function savingCost(credits: Credits): string {
  const { freeRefinements } = credits;
  if (freeRefinements === 0)
    return `Guardar es gratis. ${nextListCost(credits)}`;
  return `Guardar es gratis. Ver la lista nueva usará ${includedChange(freeRefinements)} gratis.`;
}

const saveLabels: Record<Operation, string> = {
  rent: "Guardar",
  buy: "Guardar búsqueda de compra",
};

function budgetEntry(needs: DraftNeeds | undefined, operation: Operation) {
  const budget = needs?.budget;
  if (!budget || operationOf(needs) !== operation) return undefined;
  const { currency, priority } = budget;
  const amount = "maxTotal" in budget ? budget.maxTotal : budget.maxMonthly;
  return { amount, currency, priority };
}

function savedNeeds(stored: StoredNeeds): SearchNeeds | undefined {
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
  draft?: SearchNeeds;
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
    const invalid = form.current?.querySelector<HTMLElement>("[aria-invalid]");
    invalid?.focus();
    // The save bar would cover a field at the bottom of the window.
    invalid?.scrollIntoView?.({ block: "center" });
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
    (entries as Partial<Needs> | undefined)?.homeKind ?? "whole_home",
  );
  const [chosenOperation, setChosenOperation] = useState<Operation>();
  const loadedOperation = operationOf(entries ?? {});
  const operation = chosenOperation ?? loadedOperation;
  const rentsRoom = operation === "rent" && homeKind === "room";
  const eitherHint =
    operation === "rent" && homeKind === "either"
      ? "Solo cuenta para depas enteros."
      : undefined;

  function showSaved(needs: SearchNeeds) {
    forgetDescribed(account?.mark);
    setErrors({});
    setFailure(undefined);
    setSaved(needs);
    setEditing(false);
  }

  async function keepInAccount(
    needs: SearchNeeds,
    save: AccountSearch["save"],
  ) {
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
    <form
      ref={form}
      onSubmit={save}
      noValidate
      className="space-y-4 [&_input]:scroll-mb-32"
    >
      {described && <DescribedNotes {...described} />}
      {initial.status === "unreadable" && !saved && (
        <ErrorNotice>
          No pudimos leer lo guardado. Llénalo de nuevo.
        </ErrorNotice>
      )}
      <Card className="divide-y divide-line">
        {takesDescription && !described && !saved && (
          <div>
            <TextLink href="/" layout="standalone">
              Descríbelo con tus palabras
            </TextLink>
          </div>
        )}
        <div className="space-y-2.5 py-4 first:pt-0">
          <OperationField value={operation} onChange={setChosenOperation} />
          {entries && operation !== loadedOperation && (
            <WaitNotice role="status">
              Al cambiar entre alquilar y comprar no reutilizamos tu presupuesto
              anterior.
            </WaitNotice>
          )}
        </div>
        {operation === "rent" && (
          <div className="py-4">
            <HomeKindField value={homeKind} onChange={setHomeKind} />
          </div>
        )}
        <BudgetField
          key={operation}
          operation={operation}
          budget={budgetEntry(entries, operation)}
          error={errors.budget}
        />
        <DistrictsField
          state={districts}
          districts={entries?.districts}
          error={errors.districts}
        />
        {!rentsRoom && (
          <MinimumField
            name="bedrooms"
            label="Dormitorios"
            need={entries?.bedrooms}
            hint={eitherHint}
            error={errors.bedrooms}
          />
        )}
        {!rentsRoom && (
          <MinimumField
            name="areaM2"
            label="Área (m²)"
            need={entries?.areaM2}
            hint={
              operation === "rent" && homeKind === "either"
                ? "No se usa si buscas cualquiera."
                : undefined
            }
            error={errors.areaM2}
          />
        )}
        <FeatureFields operation={operation} needs={entries} />
      </Card>
      {operation === "buy" && (
        <Hint>
          En modo compra ocultamos habitaciones y necesidades exclusivas de
          alquiler (amoblado, refrigeradora y lavadora).
        </Hint>
      )}
      <StickyBar>
        {failure && <ErrorNotice>{failure}</ErrorNotice>}
        <div className="flex flex-col gap-1.5 text-center md:flex-row md:items-center md:justify-between md:gap-4 md:text-right">
          <Button type="submit" busy={saving}>
            {saving ? "Guardando…" : saveLabels[operation]}
          </Button>
          {account && <Hint>{savingCost(account.credits)}</Hint>}
        </div>
      </StickyBar>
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
  if (stored === undefined)
    return (
      <Card>
        <p role="status">Cargando…</p>
      </Card>
    );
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
