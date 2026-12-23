"use client";

import { useState } from "react";
import { BuyCredits } from "@/modules/credits/buy-credits";
import {
  balanceText,
  failed,
  noCredits,
  priced,
  refinementCount,
  refusals,
} from "@/modules/credits/labels";
import {
  resultPrice,
  type Credits,
  type Refusal,
} from "@/modules/credits/schema";
import { NextStep } from "./needs-gate";

export type OpenShortlist = (input: {
  pay: boolean;
}) => Promise<"delivered" | "no_match" | Refusal>;

export function Offer({
  credits: { balance, onSale, freeRefinements, refinementsPerCredit },
  open,
}: {
  credits: Credits;
  open: OpenShortlist;
}) {
  const [opening, setOpening] = useState(false);
  const [problem, setProblem] = useState<string>();
  const free = freeRefinements > 0;
  const label = free ? "Ver mis opciones" : priced("Ver mis opciones");

  async function show() {
    setOpening(true);
    setProblem(undefined);
    try {
      const status = await open({ pay: !free });
      if (status !== "delivered" && status !== "no_match")
        setProblem(refusals[status]);
    } catch (cause) {
      console.warn("The shortlist cannot be opened", cause);
      setProblem(failed);
    } finally {
      setOpening(false);
    }
  }

  if (!free && balance < resultPrice)
    return (
      <div className="space-y-4">
        <div role="status">
          <p className="font-semibold">Hay avisos que encajan.</p>
          <p>
            {noCredits} <BuyCredits onSale={onSale} />
          </p>
        </div>
        <NextStep href="/necesidades" label="Cambiar mis necesidades" />
      </div>
    );
  return (
    <div className="space-y-3">
      <p className="font-semibold">Hay avisos que encajan.</p>
      <button
        type="button"
        onClick={show}
        disabled={opening}
        className="bg-foreground text-background w-full rounded px-4 py-3 font-semibold disabled:opacity-60"
      >
        {opening ? "Abriendo…" : label}
      </button>
      <p className="text-sm">
        {free
          ? `Gratis: ${freeRefinements === 1 ? "te queda" : "te quedan"} ${refinementCount(freeRefinements)}.`
          : `Incluye ${refinementCount(refinementsPerCredit)}. ${balanceText(balance)}`}
      </p>
      {problem && <p role="alert">{problem}</p>}
    </div>
  );
}
