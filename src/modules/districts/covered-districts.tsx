"use client";

import { useEffect, useState } from "react";
import { districtsResponseSchema, type District } from "./schema";

type State =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; districts: District[] };

async function fetchDistricts(signal: AbortSignal): Promise<District[]> {
  const response = await fetch("/api/districts", { signal });
  if (!response.ok)
    throw new Error(`GET /api/districts returned ${response.status}`);
  return districtsResponseSchema.parse(await response.json()).districts;
}

export function CoveredDistricts() {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    fetchDistricts(controller.signal)
      .then((districts) => setState({ status: "ready", districts }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, []);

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
