"use client";

import Link from "next/link";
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
      <div className="flex items-start justify-between gap-4 rounded border border-current/30 p-4">
        <p className="text-lg font-semibold">{creditCount(credits)}</p>
        <p className="text-right">
          <span className="block text-lg font-semibold">
            {formatPrice(priceInCentimos)}
          </span>
          <span className="text-sm">Precio total, con IGV</span>
        </p>
      </div>
      {problem && <p role="alert">{buyProblems[problem]}</p>}
      <button
        type="submit"
        disabled={paying}
        className="bg-foreground text-background w-full rounded px-4 py-3 font-semibold disabled:opacity-60"
      >
        {paying ? "Abriendo…" : "Pagar con Yape o tarjeta"}
      </button>
      <p className="text-sm">
        Al pagar, aceptas los{" "}
        <Link href="/terminos" className="underline">
          términos
        </Link>
        .
      </p>
    </form>
  );
}
