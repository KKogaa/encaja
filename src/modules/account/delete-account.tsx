"use client";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { ErrorNotice } from "@/components/notice";

import { useState } from "react";
import {
  forgetStoredListings,
  forgetStoredSaleListings,
} from "@/modules/listings/storage";
import { forgetStoredNeeds } from "@/modules/needs/storage";
import { forgetBrowserHomes } from "@/modules/saved-homes/storage";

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
      forgetStoredSaleListings();
      forgetBrowserHomes();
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
        <Button
          type="button"
          onClick={() =>
            window.location.assign(new URL("/", window.location.origin))
          }
        >
          Ir al inicio
        </Button>
      </div>
    );
  }

  if (step === "idle") {
    return (
      <Button
        type="button"
        kind="danger-quiet"
        icon="trash"
        onClick={() => setStep("confirming")}
      >
        Eliminar mi cuenta
      </Button>
    );
  }

  return (
    <Card className="space-y-3 border-[1.5px] border-danger">
      <p>
        Se borrará todo lo que guardaste y perderás tus créditos. No se puede
        deshacer.
      </p>
      {failed && (
        <ErrorNotice>No pudimos terminar. Inténtalo de nuevo.</ErrorNotice>
      )}
      <div className="flex flex-col gap-2.5 md:flex-row">
        <Button
          type="button"
          kind="danger"
          onClick={confirm}
          busy={step === "deleting"}
        >
          {step === "deleting" ? "Eliminando…" : "Sí, eliminar"}
        </Button>
        <Button
          type="button"
          kind="secondary"
          onClick={() => setStep("idle")}
          disabled={step === "deleting"}
        >
          Cancelar
        </Button>
      </div>
    </Card>
  );
}
