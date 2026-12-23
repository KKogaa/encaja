import type { District } from "@/modules/districts/schema";
import { formatMoney } from "@/modules/listings/fact-rows";
import { features, priorityLabels } from "@/modules/needs/labels";
import type { Needs, Priority } from "@/modules/needs/schema";
import { needLabels } from "./labels";
import { needKeySchema, type Match, type NeedKey } from "./schema";

export type ChangedNeed = { label: string; before: string; after: string };

const notAsked = "sin pedir";

function prioritized(text: string, priority: Priority): string {
  return `${text} (${priorityLabels[priority].toLowerCase()})`;
}

function values(needs: Needs, districts: District[]) {
  const { budget, bedrooms, areaM2 } = needs;
  const names = new Map(districts.map(({ slug, name }) => [slug, name]));
  const asked: Partial<Record<NeedKey, string>> = {
    budget: prioritized(
      formatMoney({ amount: budget.maxMonthly, currency: budget.currency }),
      budget.priority,
    ),
    districts: prioritized(
      needs.districts.slugs.map((slug) => names.get(slug) ?? slug).join(" o "),
      needs.districts.priority,
    ),
    bedrooms:
      bedrooms && prioritized(`${bedrooms.min} o más`, bedrooms.priority),
    areaM2: areaM2 && prioritized(`${areaM2.min} m²`, areaM2.priority),
  };
  features.forEach((feature) => {
    const need = needs[feature];
    asked[feature] = need && prioritized("sí", need.priority);
  });
  return asked;
}

/** Every need that differs, so that no change goes unsaid. */
export function changedNeeds(
  before: Needs,
  after: Needs,
  districts: District[],
): ChangedNeed[] {
  const was = values(before, districts);
  const is = values(after, districts);
  return needKeySchema.options
    .filter((need) => was[need] !== is[need])
    .map((need) => ({
      label: needLabels[need],
      before: was[need] ?? notAsked,
      after: is[need] ?? notAsked,
    }));
}

export function homeName({ listing, cost }: Match): string {
  const district = listing.facts.district ?? "Distrito no indicado";
  if (cost.status === "unknown") return district;
  const { amount, currency } = cost;
  return `${district} · ${formatMoney({ amount: Math.round(amount), currency })}`;
}

/** What to say under a home whose place changed; nothing if it did not. */
export function movement(
  before: Match[],
  match: Match,
  position: number,
): string | undefined {
  const was = before.findIndex(
    ({ listing }) => listing.id === match.listing.id,
  );
  if (was === -1) return "Nuevo en la lista";
  return was === position ? undefined : `Antes: ${was + 1}.º`;
}
