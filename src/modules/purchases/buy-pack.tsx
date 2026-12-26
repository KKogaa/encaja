"use client";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Hint } from "@/components/field";
import { TextLink } from "@/components/link";
import { ErrorNotice } from "@/components/notice";

import { useActionState, useState } from "react";
import { creditCount } from "@/modules/credits/labels";
import { buyProblems, formatPrice } from "./labels";
import { packCode, type BuyProblem, type Pack, type Packs } from "./schema";

const totalPrice = "Precio total, con IGV";

function OnlyPack({ pack }: { pack: Pack }) {
  return (
    <Card className="flex items-start justify-between gap-4">
      <input type="hidden" name="pack" value={packCode(pack)} />
      <p className="font-display text-xl font-bold">
        {creditCount(pack.credits)}
      </p>
      <p className="text-right">
        <span className="block font-display text-xl font-bold whitespace-nowrap">
          {formatPrice(pack.priceInCentimos)}
        </span>
        <span className="text-sm text-muted">{totalPrice}</span>
      </p>
    </Card>
  );
}

function PackChoices({
  packs,
  chosen,
}: {
  packs: Packs;
  chosen: FormDataEntryValue | null;
}) {
  return (
    <Card role="radiogroup" aria-label="Créditos">
      {packs.map((pack) => {
        const code = packCode(pack);
        return (
          <label
            key={code}
            className="flex min-h-12 cursor-pointer items-center gap-3 font-display text-xl font-bold"
          >
            <input
              type="radio"
              name="pack"
              value={code}
              defaultChecked={code === chosen}
              className="size-5 shrink-0"
            />
            <span className="grow">{creditCount(pack.credits)}</span>{" "}
            <span className="whitespace-nowrap">
              {formatPrice(pack.priceInCentimos)}
            </span>
          </label>
        );
      })}
      <p className="text-right text-sm text-muted">{totalPrice}</p>
    </Card>
  );
}

export function BuyPack({
  packs,
  buy,
}: {
  packs: Packs;
  buy: (
    previous: BuyProblem | undefined,
    form: FormData,
  ) => Promise<BuyProblem | undefined>;
}) {
  const [problem, submit, paying] = useActionState(buy, undefined);
  const [chosen, choose] = useState<FormDataEntryValue | null>(
    packCode(packs[0]),
  );
  return (
    <form
      action={submit}
      onSubmit={(event) =>
        choose(new FormData(event.currentTarget).get("pack"))
      }
      className="space-y-4"
    >
      {packs.length > 1 ? (
        <PackChoices packs={packs} chosen={chosen} />
      ) : (
        <OnlyPack pack={packs[0]} />
      )}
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
