"use client";

import { useState } from "react";
import { forgetStoredListings } from "@/modules/listings/storage";
import { forgetStoredNeeds } from "@/modules/needs/storage";

const primary = "w-full rounded px-4 py-3 font-semibold";

type Step = "idle" | "confirming" | "deleting" | "deleted";

export function DeleteAccount({
  deleteAccount,
}: {
  deleteAccount: () => Promise<void>;
}) {
  const [step, setStep] = useState<Step>("idle");
  const [failed, setFailed] = useState(false);

  async function confirm() {
    setStep("deleting");
    setFailed(false);
    try {
      await deleteAccount();
      forgetStoredNeeds();
      forgetStoredListings();
      setStep("deleted");
    } catch (error) {
      console.warn("Account cannot be deleted", error);
      setFailed(true);
      setStep("confirming");
    }
  }

  if (step === "deleted") {
    return (
      <div className="space-y-4">
        <p role="status">Borramos tu cuenta y tus datos.</p>
        {/* A full load, so sign-in state is read again. */}
        <button
          type="button"
          onClick={() =>
            window.location.assign(new URL("/", window.location.origin))
          }
          className={`bg-foreground text-background ${primary}`}
        >
          Ir al inicio
        </button>
      </div>
    );
  }

  if (step === "idle") {
    return (
      <button
        type="button"
        onClick={() => setStep("confirming")}
        className="underline"
      >
        Eliminar mi cuenta
      </button>
    );
  }

  return (
    <div className="space-y-3">
      <p>
        Se borrará todo lo que guardaste y perderás tus créditos. No se puede
        deshacer.
      </p>
      {failed && <p role="alert">No pudimos terminar. Inténtalo de nuevo.</p>}
      <button
        type="button"
        onClick={confirm}
        disabled={step === "deleting"}
        className={`bg-red-700 text-white disabled:opacity-60 ${primary}`}
      >
        Sí, eliminar
      </button>
      <button
        type="button"
        onClick={() => setStep("idle")}
        disabled={step === "deleting"}
        className={`border border-current/30 ${primary}`}
      >
        Cancelar
      </button>
    </div>
  );
}
