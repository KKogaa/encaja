"use client";

import { useDistricts } from "./use-districts";

export function CoveredDistricts() {
  const state = useDistricts();

  if (state.status === "loading")
    return <p role="status">Cargando distritos…</p>;
  if (state.status === "error") {
    return (
      <p role="alert">
        No pudimos cargar los distritos. Recarga la página para reintentar.
      </p>
    );
  }
  return (
    <ul className="flex flex-wrap gap-2">
      {state.districts.map(({ slug, name }) => (
        <li
          key={slug}
          className="rounded-full border border-current/20 px-3 py-1"
        >
          {name}
        </li>
      ))}
    </ul>
  );
}
