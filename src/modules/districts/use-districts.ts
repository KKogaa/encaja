"use client";

import { useEffect, useState } from "react";
import { districtsResponseSchema, type District } from "./schema";

export type DistrictsState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; districts: District[] };

async function fetchDistricts(signal: AbortSignal): Promise<District[]> {
  const response = await fetch("/api/districts", { signal });
  if (!response.ok)
    throw new Error(`GET /api/districts returned ${response.status}`);
  return districtsResponseSchema.parse(await response.json()).districts;
}

export function useDistricts(): DistrictsState {
  const [state, setState] = useState<DistrictsState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    fetchDistricts(controller.signal)
      .then((districts) => setState({ status: "ready", districts }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, []);

  return state;
}
