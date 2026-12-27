"use client";

import { Button, ButtonLink } from "@/components/button";
import { Card } from "@/components/card";
import { Hint } from "@/components/field";
import { ErrorNotice, WaitNotice } from "@/components/notice";

import { useState } from "react";
import { BuyCredits, notOnSale } from "@/modules/credits/buy-credits";
import {
  balanceText,
  costText,
  creditCount,
  failed,
  includedChange,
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

export function paidUse({
  balance,
  refinementsPerCredit,
}: Pick<Credits, "balance" | "refinementsPerCredit">): string {
  if (refinementsPerCredit === 0) return balanceText(balance);
  return `Incluye ${refinementCount(refinementsPerCredit)}. ${balanceText(balance)}`;
}

export function Offer({
  credits,
  open,
  onHomesMissing,
}: {
  credits: Credits;
  open: OpenShortlist;
  onHomesMissing: (missing: boolean) => void;
}) {
  const [opening, setOpening] = useState(false);
  const [problem, setProblem] = useState<string>();
  const { balance, priceFrom, freeRefinements, refinementsPerCredit } = credits;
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
      <Card className="space-y-4">
        <p className="font-semibold">Hay avisos que encajan.</p>
        <WaitNotice role="status">
          {priceFrom === undefined
            ? `${noCredits} ${notOnSale}`
            : `Te falta ${creditCount(resultPrice)} para verlos.`}
        </WaitNotice>
        {priceFrom !== undefined && (
          <BuyCredits
            priceFrom={priceFrom}
            from="/opciones"
            variant="primary"
          />
        )}
        <Hint>
          {costText("Una lista cuesta", refinementsPerCredit)} Si nada encaja,
          no pagas.
        </Hint>
        <ButtonLink href="/necesidades" kind="quiet" size="small" icon="pencil">
          Cambiar mis necesidades
        </ButtonLink>
      </Card>
    );
  return (
    <Card className="space-y-3">
      <p className="font-semibold">Hay avisos que encajan.</p>
      {problem && <ErrorNotice>{problem}</ErrorNotice>}
      <Button type="button" onClick={show} busy={opening}>
        {opening ? "Abriendo…" : label}
      </Button>
      <Hint>
        {free
          ? `Gratis: usa ${includedChange(freeRefinements)}.`
          : paidUse(credits)}
      </Hint>
    </Card>
  );
}
