import type { District } from "@/modules/districts/schema";
import {
  currencySymbols,
  featureLabels,
  features,
  priorityLabels,
} from "./labels";
import type { Needs, Priority } from "./schema";

type Row = { label: string; priority: Priority };

function rows(needs: Needs, districts: District[]): Row[] {
  const { budget, bedrooms, areaM2 } = needs;
  const names = needs.districts.slugs.map(
    (slug) =>
      districts.find((district) => district.slug === slug)?.name ?? slug,
  );
  return [
    {
      label: `Presupuesto: hasta ${currencySymbols[budget.currency]} ${budget.maxMonthly.toLocaleString("es-PE")} al mes`,
      priority: budget.priority,
    },
    {
      label: `Distrito: ${names.join(" o ")}`,
      priority: needs.districts.priority,
    },
    ...(bedrooms
      ? [
          {
            label: `Dormitorios: ${bedrooms.min} o más`,
            priority: bedrooms.priority,
          },
        ]
      : []),
    ...(areaM2
      ? [{ label: `Área: ${areaM2.min} m² o más`, priority: areaM2.priority }]
      : []),
    ...features.flatMap((feature) => {
      const need = needs[feature];
      return need
        ? [{ label: featureLabels[feature], priority: need.priority }]
        : [];
    }),
  ];
}

export function NeedsSummary({
  needs,
  districts,
}: {
  needs: Needs;
  districts: District[];
}) {
  return (
    <section aria-labelledby="saved-needs" className="space-y-3">
      <h2 id="saved-needs" className="font-medium">
        Tus necesidades guardadas
      </h2>
      <ul className="space-y-2">
        {rows(needs, districts).map(({ label, priority }) => (
          <li key={label} className="flex flex-wrap justify-between gap-2">
            <span>{label}</span>
            <strong>{priorityLabels[priority]}</strong>
          </li>
        ))}
      </ul>
      <p className="text-sm">Se guardan solo en este navegador.</p>
    </section>
  );
}
