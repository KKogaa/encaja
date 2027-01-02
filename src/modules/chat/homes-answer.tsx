"use client";

import { useId, useState, type ComponentProps } from "react";
import { buttonClass, ButtonLink } from "@/components/button";
import { Icon } from "@/components/icon";
import type { District } from "@/modules/districts/schema";
import { formatMoney } from "@/modules/listings/fact-rows";
import type { Needs } from "@/modules/needs/schema";
import { matchConfig } from "@/modules/shortlist/match-config";
import { Matches } from "@/modules/shortlist/matches";
import { orderExplanationFor } from "@/modules/shortlist/rank-reason";
import { RateNote } from "@/modules/shortlist/rate-note";
import type { Alternatives } from "@/modules/shortlist/schema";
import { formatDistricts } from "./missing-needs";
import type { RentalSelection } from "./use-chat";

function OrderBlock({ homeKind, near }: Pick<Needs, "homeKind" | "near">) {
  return (
    <details className="group/order rounded-card bg-card px-4 py-0.5 md:px-5.5">
      <summary className="flex min-h-13 cursor-pointer list-none items-center justify-between gap-3 py-1 font-semibold [&::-webkit-details-marker]:hidden group-open/order:text-primary group-open/order:[&_svg]:rotate-180">
        <h2
          id="chat-order"
          className="font-sans text-base font-semibold tracking-normal"
        >
          Cómo los ordenamos
        </h2>
        <Icon name="chevron-down" />
      </summary>
      <p className="max-w-160 border-t border-line py-3">
        {orderExplanationFor(homeKind, near)}
      </p>
    </details>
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
    districts.filter(({ slug }) => needs.districts?.slugs.includes(slug)),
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
  const id = useId();
  if (suggestions.length === 0) return null;
  return (
    <section
      aria-label={title}
      className="w-full max-w-[520px] rounded-card bg-card px-4 py-2 md:px-5.5"
    >
      <h2 className="py-2 text-[1.0625rem]">{title}</h2>
      <ul className="divide-y divide-line border-t border-line">
        {suggestions.map(({ label, detail, prompt }, index) => (
          <li key={label}>
            {onSuggest ? (
              <button
                type="button"
                aria-labelledby={`${id}${index}`}
                aria-describedby={`${id}${index}-detail`}
                className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 py-2.5 text-left text-primary hover:[&>span>span:first-child]:underline"
                onClick={() => onSuggest(prompt)}
              >
                <span className="min-w-0">
                  <span
                    id={`${id}${index}`}
                    className="block font-semibold text-foreground"
                  >
                    {label}
                  </span>
                  <span
                    id={`${id}${index}-detail`}
                    className="mt-0.5 block text-sm text-muted"
                  >
                    {detail}
                  </span>
                </span>
                <Icon name="arrow-right" />
              </button>
            ) : (
              <p className="min-h-14 py-2.5">
                <span className="font-semibold text-foreground">{label}</span>
                <span className="mt-0.5 block text-sm text-muted">
                  {detail}
                </span>
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function HomesAnswer({
  selection,
  districts,
  previous,
  explain,
  answers,
  onSuggest,
  heading,
  headingId,
  paid,
}: {
  selection: RentalSelection;
  districts: District[];
  onSuggest?: (text: string) => void;
  heading?: string;
  headingId?: string;
  paid?: boolean;
} & Pick<ComponentProps<typeof Matches>, "previous" | "explain" | "answers">) {
  const [orderOpen, setOrderOpen] = useState(false);
  const orderId = useId();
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
      {heading ? (
        <>
          <div className="flex items-center justify-between gap-3">
            <h2 id={headingId} className="text-[1.1875rem] md:text-[1.375rem]">
              <span role="status">{heading}</span>
            </h2>
            {matches.length > 1 && (
              <button
                type="button"
                data-order=""
                aria-expanded={orderOpen}
                aria-controls={orderId}
                onClick={() => setOrderOpen((open) => !open)}
                className={buttonClass({
                  kind: "quiet",
                  size: "small",
                  compact: true,
                  className:
                    "px-1! whitespace-nowrap aria-expanded:[&_svg]:rotate-180",
                })}
              >
                Cómo los ordenamos <Icon name="chevron-down" />
              </button>
            )}
          </div>
          {matches.length > 1 && (
            <p
              id={orderId}
              hidden={!orderOpen}
              className="rounded-card bg-card p-4"
            >
              {orderExplanationFor(needs.homeKind, needs.near)}
            </p>
          )}
        </>
      ) : (
        matches.length > 1 && (
          <OrderBlock homeKind={needs.homeKind} near={needs.near} />
        )
      )}
      <Matches
        matches={matches}
        previous={previous}
        currency={needs.budget.currency}
        askedKind={needs.homeKind}
        explain={explain}
        answers={answers}
        openReasons
        paid={paid}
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
      <ButtonLink
        href="/opciones"
        kind="secondary"
        size="small"
        compact
        icon="compare"
        className="self-start"
      >
        Comparar o agregar avisos
      </ButtonLink>
    </>
  );
}
