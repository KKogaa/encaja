import Link from "next/link";
import type { District } from "@/modules/districts/schema";
import {
  currencyLabels,
  featureLabels,
  features,
  priorityLabels,
} from "./labels";
import { prioritySchema, type Needs, type Priority } from "./schema";

type Row = { label: string; priority: Priority };

function rows(needs: Needs, districts: District[]): Row[] {
  const { budget, bedrooms, areaM2 } = needs;
  const namesBySlug = new Map(districts.map(({ slug, name }) => [slug, name]));
  const names = needs.districts.slugs.map(
    (slug) => namesBySlug.get(slug) ?? slug,
  );
  return [
    {
      label: `Hasta ${currencyLabels[budget.currency]} ${budget.maxMonthly.toLocaleString("es-PE")} al mes`,
      priority: budget.priority,
    },
    { label: names.join(" o "), priority: needs.districts.priority },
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
      return need
        ? [{ label: featureLabels[feature], priority: need.priority }]
        : [];
    }),
  ];
}

function Group({ priority, items }: { priority: Priority; items: Row[] }) {
  if (items.length === 0) return null;
  return (
    <div className="space-y-2">
      <h2 className="font-semibold">{priorityLabels[priority]}</h2>
      <ul aria-label={priorityLabels[priority]} className="list-disc pl-5">
        {items.map(({ label }) => (
          <li key={label}>{label}</li>
        ))}
      </ul>
    </div>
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
  return (
    <section aria-label="Tus necesidades guardadas" className="space-y-6">
      {prioritySchema.options.map((priority) => (
        <Group
          key={priority}
          priority={priority}
          items={all.filter((row) => row.priority === priority)}
        />
      ))}
      <p className="text-sm">
        {inAccount
          ? "Guardado en tu cuenta. Solo tú lo ves."
          : "Guardado solo en este navegador."}
      </p>
      <button
        type="button"
        onClick={onEdit}
        className="bg-foreground text-background w-full rounded px-4 py-3 font-semibold"
      >
        Editar
      </button>
      <Link href="/avisos" className="block py-2 text-center underline">
        Agregar un aviso
      </Link>
      <Link href="/opciones" className="block py-2 text-center underline">
        Ver mis opciones
      </Link>
    </section>
  );
}
