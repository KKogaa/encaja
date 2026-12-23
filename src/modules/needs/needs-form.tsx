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
import {
  parseStoredNeeds,
  readStoredText,
  storeNeeds,
  type StoredNeeds,
} from "./storage";

const subscribeToNothing = () => () => {};

function Editor({ initial }: { initial: StoredNeeds }) {
  const initialNeeds = initial.status === "saved" ? initial.needs : undefined;
  const [saved, setSaved] = useState(initialNeeds);
  const [editing, setEditing] = useState(!initialNeeds);
  const [errors, setErrors] = useState<string[]>([]);
  const districts = useDistricts();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = readNeedsForm(new FormData(event.currentTarget));
    if (!result.ok) return setErrors(result.errors);
    if (!storeNeeds(result.needs))
      return setErrors(["Tu navegador no permite guardar."]);
    setErrors([]);
    setSaved(result.needs);
    setEditing(false);
  }

  if (saved && !editing) {
    return (
      <NeedsSummary
        needs={saved}
        districts={districts.status === "ready" ? districts.districts : []}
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
        <BudgetField budget={saved?.budget} />
        <DistrictsField state={districts} districts={saved?.districts} />
        <MinimumField
          name="bedrooms"
          label="Dormitorios"
          need={saved?.bedrooms}
        />
        <MinimumField name="areaM2" label="Área (m²)" need={saved?.areaM2} />
        <FeatureFields needs={saved} />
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
        className="bg-foreground text-background w-full rounded px-4 py-3 font-semibold"
      >
        Guardar
      </button>
    </form>
  );
}

export function NeedsForm() {
  const stored = useSyncExternalStore(
    subscribeToNothing,
    readStoredText,
    () => undefined,
  );
  if (stored === undefined) return <p role="status">Cargando…</p>;
  return <Editor initial={parseStoredNeeds(stored)} />;
}
