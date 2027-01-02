"use client";

import Link from "next/link";
import { buttonClass } from "@/components/button";
import { Icon } from "@/components/icon";
import { ErrorNotice, WaitNotice } from "@/components/notice";
import { savedHomesConfig } from "./config";
import { useSavedHomes } from "./saved-homes-provider";
import { isValidSavedHomeId, type SavedSummary } from "./schema";

const viewSavedLinkClass =
  "inline-flex min-h-11 items-center text-sm font-bold text-primary underline underline-offset-4 hover:decoration-2";

export function SaveButton({
  id,
  title,
  home,
  className = "",
}: {
  id: string;
  title: string;
  home: SavedSummary;
  className?: string;
}) {
  const ctx = useSavedHomes();
  if (!ctx || !isValidSavedHomeId(id)) return null;
  const isSaved = ctx.savedIds.has(id);
  const label = isSaved ? "Guardado" : "Guardar";
  return (
    <button
      type="button"
      aria-pressed={isSaved}
      aria-label={`${label}: ${title}`}
      onClick={() => ctx.toggle(id, home)}
      className={buttonClass({
        kind: "quiet",
        size: "small",
        compact: true,
        className: `whitespace-nowrap ${className}`,
      })}
    >
      <Icon name="bookmark" filled={isSaved} />
      {label}
    </button>
  );
}

export function SaveOutcomeNote({
  id,
  className = "",
}: {
  id: string;
  className?: string;
}) {
  const ctx = useSavedHomes();
  const outcome = ctx?.outcomes[id];
  if (!outcome) return null;

  if (outcome === "saved") {
    return (
      <div
        className={`flex flex-wrap items-center justify-end gap-x-1 text-sm ${className}`}
      >
        {ctx.inBrowser && <p>Solo en este navegador.</p>}
        <Link href="/guardados" className={viewSavedLinkClass}>
          Ver guardados
        </Link>
      </div>
    );
  }

  if (outcome === "full") {
    return (
      <WaitNotice role="status" className={`text-sm ${className}`}>
        <p>
          Ya tienes {savedHomesConfig.maxSaved} guardados, el máximo. Quita uno
          para guardar este.
        </p>
        <Link
          href="/guardados"
          className="mt-1 inline-block font-bold underline underline-offset-4"
        >
          Ver guardados
        </Link>
      </WaitNotice>
    );
  }

  if (outcome === "blocked") {
    return (
      <div className={className}>
        <ErrorNotice>
          <p className="text-sm">
            Tu navegador no deja guardar avisos.
            {ctx.canSignIn && " Ingresa para guardarlos en tu cuenta."}
          </p>
        </ErrorNotice>
      </div>
    );
  }

  if (outcome === "gone") {
    return (
      <div className={className}>
        <ErrorNotice>
          <p className="text-sm">
            Este aviso ya no está publicado en encaja. No se guardó.
          </p>
        </ErrorNotice>
      </div>
    );
  }

  if (outcome === "failed_remove") {
    return (
      <div className={className}>
        <ErrorNotice>
          <p className="text-sm">No se pudo quitar. Intenta de nuevo.</p>
        </ErrorNotice>
      </div>
    );
  }

  return (
    <div className={className}>
      <ErrorNotice>
        <p className="text-sm">No se pudo guardar. Intenta de nuevo.</p>
      </ErrorNotice>
    </div>
  );
}
