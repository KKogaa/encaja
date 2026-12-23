"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { useDistricts } from "@/modules/districts/use-districts";
import {
  BudgetField,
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
  const [start] = useState(initial);
  const initialNeeds = start.status === "saved" ? start.needs : undefined;
  const [saved, setSaved] = useState(initialNeeds);
  const [errors, setErrors] = useState<string[]>([]);
  const districts = useDistricts();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = readNeedsForm(new FormData(event.currentTarget));
    if (!result.ok) return setErrors(result.errors);
    if (!storeNeeds(result.needs)) {
      return setErrors([
        "No pudimos guardar en este navegador. Revisa que permita almacenar datos.",
      ]);
    }
    setErrors([]);
    setSaved(result.needs);
  }

  return (
    <div className="space-y-8">
      {start.status === "unreadable" && !saved && (
        <p role="alert">
          No pudimos leer tus necesidades guardadas. Vuelve a indicarlas.
        </p>
      )}
      <form onSubmit={save} noValidate className="space-y-6">
        <BudgetField budget={initialNeeds?.budget} />
        <DistrictsField state={districts} districts={initialNeeds?.districts} />
        <MinimumField
          name="bedrooms"
          label="Dormitorios (mínimo)"
          need={initialNeeds?.bedrooms}
        />
        <MinimumField
          name="areaM2"
          label="Área en m² (mínimo)"
          need={initialNeeds?.areaM2}
        />
        <FeatureFields needs={initialNeeds} />
        {errors.length > 0 && (
          <ul role="alert" className="list-disc pl-5">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        )}
        <button type="submit" className="rounded border px-4 py-2 font-medium">
          Guardar
        </button>
      </form>
      {saved && (
        <NeedsSummary
          needs={saved}
          districts={districts.status === "ready" ? districts.districts : []}
        />
      )}
    </div>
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
