"use client";

import { Button } from "@/components/button";
import { Hint } from "@/components/field";
import { ErrorNotice, WaitNotice } from "@/components/notice";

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

type OpenStatus = "delivered" | "no_match" | "homes_unavailable" | Refusal;

export type OpenShortlist = (input: { pay: boolean }) => Promise<OpenStatus>;

function problemWith(status: OpenStatus): string | undefined {
  switch (status) {
    case "delivered":
    case "no_match":
    case "homes_unavailable":
      return undefined;
    default:
      return refusals[status];
  }
}

export function Offer({
  credits: { balance, onSale, freeRefinements, refinementsPerCredit },
  open,
  onHomesMissing,
}: {
  credits: Credits;
  open: OpenShortlist;
  onHomesMissing: (missing: boolean) => void;
}) {
  const [opening, setOpening] = useState(false);
  const [problem, setProblem] = useState<string>();
  const free = freeRefinements > 0;
  const label = free ? "Ver mis opciones" : priced("Ver mis opciones");

  async function show() {
    setOpening(true);
    setProblem(undefined);
    onHomesMissing(false);
    try {
      const status = await open({ pay: !free });
      onHomesMissing(status === "homes_unavailable");
      setProblem(problemWith(status));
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
        <WaitNotice role="status">
          <p>Hay avisos que encajan.</p>
          <p>
            {noCredits} <BuyCredits onSale={onSale} />
          </p>
        </WaitNotice>
        <NextStep href="/necesidades" label="Cambiar mis necesidades" />
      </div>
    );
  return (
    <div className="space-y-3">
      <p className="font-semibold">Hay avisos que encajan.</p>
      {problem && <ErrorNotice>{problem}</ErrorNotice>}
      <Button type="button" onClick={show} disabled={opening}>
        {opening ? "Abriendo…" : label}
      </Button>
      <Hint>
        {free
          ? `Gratis: ${freeRefinements === 1 ? "te queda" : "te quedan"} ${refinementCount(freeRefinements)}.`
          : `Incluye ${refinementCount(refinementsPerCredit)}. ${balanceText(balance)}`}
      </Hint>
    </div>
  );
}
