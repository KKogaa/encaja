"use client";

import { ErrorNotice } from "@/components/notice";

import { useDistricts } from "./use-districts";

export function CoveredDistricts() {
  const state = useDistricts();

  if (state.status === "loading") {
    return (
      <p role="status" className="text-muted">
        Cargando distritos…
      </p>
    );
  }
  if (state.status === "error") {
    return (
      <ErrorNotice>
        No pudimos cargar los distritos. Recarga la página para reintentar.
      </ErrorNotice>
    );
  }
  return (
    <ul className="flex flex-wrap gap-x-4.5 gap-y-1 font-semibold">
      {state.districts.map(({ slug, name }) => (
        <li key={slug}>{name}</li>
      ))}
    </ul>
  );
}
