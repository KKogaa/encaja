import { Button, ButtonLink } from "@/components/button";
import { Card } from "@/components/card";
import { Hint } from "@/components/field";
import type { District } from "@/modules/districts/schema";
import { nearNeedText } from "@/modules/shortlist/nearness";
import {
  currencyLabels,
  equipment,
  equipmentLabel,
  featureLabels,
  featureNoun,
  features,
  isEquipment,
  priorityLabels,
} from "./labels";
import type { DraftNeeds } from "./reading";
import {
  isPurchase,
  prioritySchema,
  type AskedKind,
  type Needs,
  type Priority,
  type SearchNeeds,
} from "./schema";

export type Row = { label: string; priority: Priority };

const searchedKindPhrases: Record<AskedKind, string> = {
  whole_home: "un depa entero",
  room: "una habitación",
  either: "un depa entero o una habitación",
};

function searchedPhrase(needs: DraftNeeds): string {
  if (isPurchase(needs)) return "comprar un depa";
  const { homeKind } = needs as Partial<Needs>;
  return searchedKindPhrases[homeKind ?? "whole_home"];
}

export function SearchedKindLine({ needs }: { needs: DraftNeeds }) {
  return (
    <p>
      Buscas <strong>{searchedPhrase(needs)}</strong>.
    </p>
  );
}

function budgetRows({ budget }: DraftNeeds): Row[] {
  if (!budget) return [];
  const symbol = currencyLabels[budget.currency];
  const label =
    "maxTotal" in budget
      ? `Precio total hasta ${symbol} ${budget.maxTotal.toLocaleString("es-PE")}`
      : `Hasta ${symbol} ${budget.maxMonthly.toLocaleString("es-PE")} al mes`;
  return [{ label, priority: budget.priority }];
}

function equipmentRows(needs: Partial<Needs>): Row[] {
  return prioritySchema.options.flatMap((priority) => {
    const things = equipment
      .filter((thing) => needs[thing]?.priority === priority)
      .map(featureNoun);
    return things.length > 0
      ? [{ label: `${equipmentLabel}: ${things.join(", ")}`, priority }]
      : [];
  });
}

export function rows(draft: DraftNeeds, districts: District[]): Row[] {
  const needs = draft as Omit<Partial<Needs>, "budget" | "operation">;
  const { bedrooms, areaM2 } = needs;
  const namesBySlug = new Map(districts.map(({ slug, name }) => [slug, name]));
  const names = needs.districts?.slugs.map(
    (slug) => namesBySlug.get(slug) ?? slug,
  );
  return [
    ...budgetRows(draft),
    ...(names && needs.districts
      ? [{ label: names.join(" o "), priority: needs.districts.priority }]
      : []),
    ...(needs.near
      ? [{ label: nearNeedText(needs.near), priority: needs.near.priority }]
      : []),
    ...(bedrooms
      ? [
          {
            label: `Dormitorios: ${bedrooms.min} o más`,
            priority: bedrooms.priority,
          },
        ]
      : []),
    ...(areaM2
      ? [{ label: `${areaM2.min} m² o más`, priority: areaM2.priority }]
      : []),
    ...features.flatMap((feature) => {
      const need = needs[feature];
      return need && !isEquipment(feature)
        ? [{ label: featureLabels[feature], priority: need.priority }]
        : [];
    }),
    ...equipmentRows(needs),
  ];
}

const markerFills: Record<Priority, string> = {
  must: "before:bg-primary",
  nice: "",
};

function Group({ priority, items }: { priority: Priority; items: Row[] }) {
  return (
    <Card as="section">
      <h2 className="mb-2">{priorityLabels[priority]}</h2>
      <ul aria-label={priorityLabels[priority]}>
        {items.map(({ label }) => (
          <li
            key={label}
            className={`flex items-center gap-3 border-t border-line py-2.25 text-[1.0625rem] font-medium before:size-5 before:shrink-0 before:rotate-45 before:scale-80 before:border-2 before:border-primary ${markerFills[priority]}`}
          >
            {label}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function NeedsSummary({
  needs,
  districts,
  inAccount,
  onEdit,
}: {
  needs: SearchNeeds;
  districts: District[];
  inAccount: boolean;
  onEdit: () => void;
}) {
  const all = rows(needs, districts);
  const groups = prioritySchema.options
    .map((priority) => ({
      priority,
      items: all.filter((row) => row.priority === priority),
    }))
    .filter(({ items }) => items.length > 0);
  return (
    <section aria-label="Tus necesidades guardadas" className="space-y-4">
      <div
        className={`grid gap-3 ${groups.length > 1 ? "md:grid-cols-[3fr_2fr]" : ""}`}
      >
        {groups.map((group) => (
          <Group key={group.priority} {...group} />
        ))}
      </div>
      <SearchedKindLine needs={needs} />
      <Hint>
        {inAccount
          ? "Guardado en tu cuenta. Solo tú lo ves."
          : "Guardado solo en este navegador."}
      </Hint>
      <div className="flex flex-col gap-2.5 md:flex-row">
        <ButtonLink href="/opciones" icon="arrow-right">
          Ver mis opciones
        </ButtonLink>
        <Button type="button" kind="secondary" icon="pencil" onClick={onEdit}>
          Cambiar
        </Button>
      </div>
      {!isPurchase(needs) && (
        <ButtonLink href="/avisos" kind="quiet" icon="plus">
          Agregar un aviso
        </ButtonLink>
      )}
    </section>
  );
}
