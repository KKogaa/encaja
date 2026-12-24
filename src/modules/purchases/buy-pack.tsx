"use client";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Hint } from "@/components/field";
import { TextLink } from "@/components/link";
import { ErrorNotice } from "@/components/notice";

import { useActionState } from "react";
import { creditCount } from "@/modules/credits/labels";
import { buyProblems, formatPrice } from "./labels";
import type { BuyProblem, Pack } from "./schema";

export function BuyPack({
  pack: { credits, priceInCentimos },
  buy,
}: {
  pack: Pack;
  buy: (
    previous: BuyProblem | undefined,
    form: FormData,
  ) => Promise<BuyProblem | undefined>;
}) {
  const [problem, submit, paying] = useActionState(buy, undefined);
  return (
    <form action={submit} className="space-y-4">
      <input type="hidden" name="credits" value={credits} />
      <input type="hidden" name="priceInCentimos" value={priceInCentimos} />
      <Card className="flex items-start justify-between gap-4">
        <p className="font-display text-xl font-bold">{creditCount(credits)}</p>
        <p className="text-right">
          <span className="block font-display text-xl font-bold whitespace-nowrap">
            {formatPrice(priceInCentimos)}
          </span>
          <span className="text-sm text-muted">Precio total, con IGV</span>
        </p>
      </Card>
      {problem && <ErrorNotice>{buyProblems[problem]}</ErrorNotice>}
      <Button type="submit" disabled={paying}>
        {paying ? "Abriendo…" : "Pagar con Yape o tarjeta"}
      </Button>
      <Hint>
        Al pagar, aceptas los <TextLink href="/terminos">términos</TextLink>.
      </Hint>
    </form>
  );
}
