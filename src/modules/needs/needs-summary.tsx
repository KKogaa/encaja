import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Hint } from "@/components/field";
import { TextLink } from "@/components/link";
import type { District } from "@/modules/districts/schema";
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
import {
  prioritySchema,
  type AskedKind,
  type Needs,
  type Priority,
} from "./schema";

export type Row = { label: string; priority: Priority };

const searchedKindPhrases: Record<AskedKind, string> = {
  whole_home: "un depa entero",
  room: "una habitación",
  either: "un depa entero o una habitación",
};

export function SearchedKindLine({
  homeKind,
}: {
  homeKind?: Needs["homeKind"];
}) {
  return (
    <p>
      Buscas <strong>{searchedKindPhrases[homeKind ?? "whole_home"]}</strong>.
    </p>
  );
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

export function rows(needs: Partial<Needs>, districts: District[]): Row[] {
  const { budget, bedrooms, areaM2 } = needs;
  const namesBySlug = new Map(districts.map(({ slug, name }) => [slug, name]));
  const names = needs.districts?.slugs.map(
    (slug) => namesBySlug.get(slug) ?? slug,
  );
  return [
    ...(budget
      ? [
          {
            label: `Hasta ${currencyLabels[budget.currency]} ${budget.maxMonthly.toLocaleString("es-PE")} al mes`,
            priority: budget.priority,
          },
        ]
      : []),
    ...(names && needs.districts
      ? [{ label: names.join(" o "), priority: needs.districts.priority }]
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
  needs: Needs;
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
    <section aria-label="Tus necesidades guardadas" className="space-y-6">
      <SearchedKindLine homeKind={needs.homeKind} />
      <div
        className={`grid gap-2.5 md:gap-3 ${groups.length > 1 ? "md:grid-cols-[3fr_2fr]" : ""}`}
      >
        {groups.map((group) => (
          <Group key={group.priority} {...group} />
        ))}
      </div>
      <Hint>
        {inAccount
          ? "Guardado en tu cuenta. Solo tú lo ves."
          : "Guardado solo en este navegador."}
      </Hint>
      <Button type="button" onClick={onEdit}>
        Editar
      </Button>
      <div className="flex flex-wrap justify-center gap-x-7 md:justify-start">
        <TextLink href="/avisos" layout="standalone">
          Agregar un aviso
        </TextLink>
        <TextLink href="/opciones" layout="standalone">
          Ver mis opciones
        </TextLink>
      </div>
    </section>
  );
}
