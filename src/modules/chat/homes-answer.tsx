import type { ComponentProps } from "react";
import { ButtonLink } from "@/components/button";
import { Card } from "@/components/card";
import { Hint } from "@/components/field";
import { TextButton, TextLink } from "@/components/link";
import type { District } from "@/modules/districts/schema";
import { formatMoney } from "@/modules/listings/fact-rows";
import type { Needs } from "@/modules/needs/schema";
import { matchConfig } from "@/modules/shortlist/match-config";
import { Matches } from "@/modules/shortlist/matches";
import { orderExplanationFor } from "@/modules/shortlist/rank-reason";
import { RateNote } from "@/modules/shortlist/rate-note";
import type { Alternatives } from "@/modules/shortlist/schema";
import { formatDistricts } from "./missing-needs";
import type { SelectionState } from "./use-chat";

function OrderBlock({ homeKind }: { homeKind?: Needs["homeKind"] }) {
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
      <p>{orderExplanationFor(homeKind)}</p>
    </section>
  );
}

type Suggestion = { label: string; detail: string; prompt: string };

function countLine(count: number, ceiling: string): string {
  return `${count} ${count === 1 ? "aviso" : "avisos"} hasta ${ceiling}`;
}

function buildSuggestions(
  needs: Needs,
  alternatives: Alternatives | undefined,
  districts: District[],
): Suggestion[] {
  if (!needs.homeKind || !alternatives) return [];
  const names = new Map(districts.map(({ slug, name }) => [slug, name]));
  const { currency, maxMonthly } = needs.budget;
  const ceiling = formatMoney({ amount: maxMonthly, currency });
  const rows: Suggestion[] = alternatives.districts.map(({ slug, homes }) => {
    const name = names.get(slug) ?? slug;
    return {
      label:
        needs.homeKind === "room"
          ? `Habitaciones en ${name}`
          : `Opciones en ${name}`,
      detail: countLine(homes, ceiling),
      prompt: `Busca también en ${name}`,
    };
  });
  if (needs.homeKind !== "room") return rows;
  const chosen = formatDistricts(
    districts.filter(({ slug }) => needs.districts.slugs.includes(slug)),
  );
  const label = chosen ? `Depas enteros en ${chosen}` : "Depas enteros";
  if (alternatives.wholeHomes > 0) {
    return [
      ...rows,
      {
        label,
        detail: countLine(alternatives.wholeHomes, ceiling),
        prompt: "Busca también departamentos enteros",
      },
    ];
  }
  if (alternatives.wholeHomesFrom !== undefined) {
    const from = formatMoney({
      amount: Math.round(alternatives.wholeHomesFrom),
      currency,
    });
    return [
      ...rows,
      {
        label,
        detail: `Desde ${from}: pasan tu máximo`,
        prompt: "Busca también departamentos enteros",
      },
    ];
  }
  return rows;
}

function AlternativesCard({
  title,
  suggestions,
  onSuggest,
}: {
  title: string;
  suggestions: Suggestion[];
  onSuggest?: (text: string) => void;
}) {
  if (suggestions.length === 0) return null;
  return (
    <Card as="section" aria-label={title} className="w-full max-w-[520px]">
      <h2 className="mb-1 font-display text-[1.0625rem] font-bold">{title}</h2>
      <ul className="divide-y divide-line">
        {suggestions.map(({ label, detail, prompt }) => (
          <li key={label} className="py-2">
            {onSuggest ? (
              <TextButton type="button" onClick={() => onSuggest(prompt)}>
                {label}
              </TextButton>
            ) : (
              <p className="font-semibold text-primary">{label}</p>
            )}
            <Hint>{detail}</Hint>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function HomesAnswer({
  selection,
  districts,
  previous,
  explain,
  answers,
  onSuggest,
}: {
  selection: SelectionState;
  districts: District[];
  onSuggest?: (text: string) => void;
} & Pick<ComponentProps<typeof Matches>, "previous" | "explain" | "answers">) {
  const { shortlist, needs } = selection;
  const result = shortlist?.result;
  const suggestions = buildSuggestions(
    needs,
    shortlist?.alternatives,
    districts,
  );
  if (result?.status === "nothing_fits")
    return (
      <AlternativesCard
        title="También puedes ver"
        suggestions={suggestions}
        onSuggest={onSuggest}
      />
    );
  if (result?.status === "no_listings" && suggestions.length > 0)
    return (
      <AlternativesCard
        title="También puedes ver"
        suggestions={suggestions}
        onSuggest={onSuggest}
      />
    );
  if (result?.status === "no_listings")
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
  if (result?.status !== "ranked") return null;

  const { matches } = result;
  const isFew =
    needs.homeKind !== undefined && matches.length < matchConfig.fewMatches;
  return (
    <>
      {matches.length > 1 && <OrderBlock homeKind={needs.homeKind} />}
      <Matches
        matches={matches}
        previous={previous}
        currency={needs.budget.currency}
        askedKind={needs.homeKind}
        explain={explain}
        answers={answers}
        openReasons
      />
      {isFew && (
        <AlternativesCard
          title="Para ver más"
          suggestions={suggestions}
          onSuggest={onSuggest}
        />
      )}
      {shortlist?.rate !== "unavailable" && shortlist && (
        <RateNote rate={shortlist.rate} />
      )}
      <TextLink href="/opciones" layout="standalone" className="self-start">
        Comparar o agregar avisos
      </TextLink>
    </>
  );
}
