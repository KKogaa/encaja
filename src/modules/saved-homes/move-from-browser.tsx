"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/button";
import { ErrorNotice, WaitNotice } from "@/components/notice";
import { savedHomesConfig } from "./config";
import { LoadingSaved } from "./loading-saved";
import { moveFromBrowser, type MoveHomes, type MoveOutcome } from "./move";
import { UnreadableNotice } from "./unreadable-notice";

function leftMessage(count: number): string {
  const [subject, verb] =
    count === 1
      ? ["1 guardado sigue", "pasará"]
      : [`${count} guardados siguen`, "pasarán"];
  return `${subject} solo en este navegador: tu cuenta ya tiene ${savedHomesConfig.maxSaved}, el máximo. Quita alguno y ${verb} a tu cuenta la próxima vez que entres a esta página.`;
}

function failedMessage(count: number): string {
  return count === 1
    ? "No pudimos pasar 1 guardado a tu cuenta. Sigue en este navegador."
    : `No pudimos pasar ${count} guardados a tu cuenta. Siguen en este navegador.`;
}

export function MoveFromBrowser({
  move,
  isAccountEmpty,
  children,
}: {
  move: MoveHomes;
  isAccountEmpty: boolean;
  children: ReactNode;
}) {
  const [outcome, setOutcome] = useState<MoveOutcome>();
  const hasStartedRef = useRef(false);

  useEffect(() => {
    if (hasStartedRef.current) return;
    hasStartedRef.current = true;
    void moveFromBrowser(move).then(setOutcome);
  }, [move]);

  if (isAccountEmpty && !outcome) return <LoadingSaved />;
  return (
    <>
      {outcome?.status === "done" && outcome.left > 0 && (
        <WaitNotice role="status">{leftMessage(outcome.left)}</WaitNotice>
      )}
      {outcome?.status === "unreadable" && <UnreadableNotice />}
      {outcome?.status === "failed" && (
        <ErrorNotice>
          <p>{failedMessage(outcome.left)}</p>
          <Button
            type="button"
            kind="quiet"
            size="small"
            compact
            icon="restart"
            className="mt-1"
            onClick={() => void moveFromBrowser(move).then(setOutcome)}
          >
            Reintentar
          </Button>
        </ErrorNotice>
      )}
      {children}
    </>
  );
}
