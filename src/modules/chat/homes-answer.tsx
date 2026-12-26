import type { ComponentProps } from "react";
import { ButtonLink } from "@/components/button";
import { TextLink } from "@/components/link";
import { Matches } from "@/modules/shortlist/matches";
import { orderExplanation } from "@/modules/shortlist/rank-reason";
import { RateNote } from "@/modules/shortlist/rate-note";
import type { SelectionState } from "./use-chat";

function OrderBlock() {
  return (
    <section
      aria-labelledby="chat-order"
      className="max-w-[640px] border-l-4 border-primary py-0.5 pl-3"
    >
      <h2
        id="chat-order"
        className="font-sans text-base font-bold tracking-normal"
      >
        Cómo los ordenamos
      </h2>
      <p>{orderExplanation}</p>
    </section>
  );
}

export function HomesAnswer({
  selection,
  previous,
  explain,
  answers,
}: { selection: SelectionState } & Pick<
  ComponentProps<typeof Matches>,
  "previous" | "explain" | "answers"
>) {
  const { shortlist, needs } = selection;
  if (shortlist?.result.status === "no_listings")
    return (
      <ButtonLink
        href="/avisos"
        kind="secondary"
        compact
        className="self-start"
      >
        Agregar un aviso
      </ButtonLink>
    );
  if (shortlist?.result.status !== "ranked") return null;

  const { matches } = shortlist.result;
  return (
    <>
      {matches.length > 1 && <OrderBlock />}
      <Matches
        matches={matches}
        previous={previous}
        currency={needs.budget.currency}
        explain={explain}
        answers={answers}
        openReasons
      />
      {shortlist.rate !== "unavailable" && <RateNote rate={shortlist.rate} />}
      <TextLink href="/opciones" layout="standalone" className="self-start">
        Comparar o agregar avisos
      </TextLink>
    </>
  );
}
