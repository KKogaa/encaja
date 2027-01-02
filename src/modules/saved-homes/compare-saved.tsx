"use client";

import { ButtonLink } from "@/components/button";
import { useBrowserHomes } from "./use-browser-homes";

export function CompareSavedLink() {
  return (
    <ButtonLink href="/comparar" icon="compare" size="small">
      Comparar guardados
    </ButtonLink>
  );
}

export function CompareBrowserSaved() {
  const stored = useBrowserHomes();
  if (stored?.status !== "saved") return null;
  const comparable = stored.value.some(({ kind }) => kind !== "project");
  return comparable ? <CompareSavedLink /> : null;
}
