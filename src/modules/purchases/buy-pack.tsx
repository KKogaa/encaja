"use client";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Hint } from "@/components/field";
import { TextLink } from "@/components/link";
import { ErrorNotice } from "@/components/notice";

import { useActionState, useCallback, useState } from "react";
import { creditCount } from "@/modules/credits/labels";
import { buyProblems, formatPrice } from "./labels";
import {
  packCode,
  type BuyProblem,
  type Pack,
  type Packs,
  type ReturnPath,
} from "./schema";

const priceClass = "font-display text-xl font-bold whitespace-nowrap";

const focus = (element: HTMLElement | null) => element?.focus();

function OnlyPack({ pack }: { pack: Pack }) {
  return (
    <Card className="flex items-center justify-between gap-4">
      <input type="hidden" name="pack" value={packCode(pack)} />
      <p className="font-display text-xl font-bold">
        {creditCount(pack.credits)}
      </p>
      <p className={priceClass}>{formatPrice(pack.priceInCentimos)}</p>
    </Card>
  );
}

function PackChoices({
  packs,
  chosen,
  disabled,
}: {
  packs: Packs;
  chosen: FormDataEntryValue | null;
  disabled: boolean;
}) {
  return (
    <Card
      role="radiogroup"
      aria-label="Créditos"
      className="divide-y divide-line py-2 md:py-2"
    >
      {packs.map((pack) => {
        const code = packCode(pack);
        const perCredit = Math.round(pack.priceInCentimos / pack.credits);
        return (
          <label
            key={code}
            className="flex min-h-14 cursor-pointer items-center gap-3 py-2"
          >
            <input
              type="radio"
              name="pack"
              value={code}
              defaultChecked={code === chosen}
              disabled={disabled}
              className="size-5 shrink-0"
            />
            <span className="grow">
              <span className="block font-display text-lg font-bold">
                {creditCount(pack.credits)}
              </span>{" "}
              <span className="block text-sm text-muted">
                {formatPrice(perCredit)} por crédito
              </span>
            </span>{" "}
            <span className={priceClass}>
              {formatPrice(pack.priceInCentimos)}
            </span>
          </label>
        );
      })}
    </Card>
  );
}

export function BuyPack({
  packs,
  returnPath,
  buy,
}: {
  packs: Packs;
  returnPath?: ReturnPath;
  buy: (
    previous: BuyProblem | undefined,
    form: FormData,
  ) => Promise<BuyProblem | undefined>;
}) {
  const [problem, submit, paying] = useActionState(buy, undefined);
  const [chosen, choose] = useState<FormDataEntryValue | null>(
    packCode(packs[0]),
  );
  const read = useCallback((form: HTMLFormElement | null) => {
    if (form) choose(new FormData(form).get("pack"));
  }, []);
  const pack =
    packs.find((offered) => packCode(offered) === chosen) ?? packs[0];
  return (
    <form
      ref={read}
      action={submit}
      onChange={(event) => read(event.currentTarget)}
      onSubmit={(event) => read(event.currentTarget)}
      className="space-y-4"
    >
      {returnPath && <input type="hidden" name="volver" value={returnPath} />}
      {packs.length > 1 ? (
        <PackChoices packs={packs} chosen={chosen} disabled={paying} />
      ) : (
        <OnlyPack pack={pack} />
      )}
      {problem && !paying && (
        <ErrorNotice ref={focus} tabIndex={-1}>
          {buyProblems[problem]}
        </ErrorNotice>
      )}
      <Button type="submit" disabled={paying} stretch>
        {paying ? "Abriendo…" : `Pagar ${formatPrice(pack.priceInCentimos)}`}
      </Button>
      <Hint>
        Precio total, con IGV. Al pagar, aceptas los{" "}
        <TextLink href="/terminos">términos</TextLink>.
      </Hint>
    </form>
  );
}
