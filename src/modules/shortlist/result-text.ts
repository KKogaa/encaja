import { formatDistricts } from "@/modules/chat/missing-needs";
import type { District } from "@/modules/districts/schema";
import { formatMoney } from "@/modules/listings/fact-rows";
import type { Needs } from "@/modules/needs/schema";
import { needLabels } from "./labels";
import type { Alternatives, ShortlistResult } from "./schema";

export function rateText(rate: ShortlistResult["rate"]): string | undefined {
  if (rate === "not_needed") return undefined;
  if (rate === "unavailable")
    return "No hay tipo de cambio. No convertimos los precios en otra moneda.";
  const price = formatMoney({ amount: rate.solesPerDollar, currency: "PEN" });
  const date = new Date(rate.date).toLocaleDateString("es-PE", {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  return `US$ 1 = ${price} (BCRP, ${date})`;
}

export function noMatchText(
  { budget, districts, homeKind }: Needs,
  { districts: elsewhere }: Pick<Alternatives, "districts">,
  covered: District[],
): string {
  const named = (slugs: string[]) =>
    formatDistricts(covered.filter(({ slug }) => slugs.includes(slug)));
  const asked = districts.priority === "must" ? named(districts.slugs) : "";
  if (homeKind === "room")
    return asked
      ? `No encontramos habitaciones en ${asked}.`
      : "No encontramos habitaciones con lo que pediste.";
  if (homeKind === "either")
    return asked
      ? `No encontramos depas enteros ni habitaciones en ${asked}.`
      : "No encontramos depas enteros ni habitaciones con lo que pediste.";
  const price = formatMoney({
    amount: budget.maxMonthly,
    currency: budget.currency,
  });
  const line = [
    "Ningún aviso encaja",
    asked && `en ${asked}`,
    budget.priority === "must" && `hasta ${price}`,
  ]
    .filter(Boolean)
    .join(" ");
  const others = named(elsewhere.map(({ slug }) => slug));
  return others
    ? `${line}. En ${others} sí hay avisos que encajan.`
    : `${line}.`;
}

function countNoun(homeKind: Needs["homeKind"], count: number): string {
  if (homeKind === "room") return count === 1 ? "habitación" : "habitaciones";
  return count === 1 ? "opción" : "opciones";
}

export function fewMatchesText(
  count: number,
  { districts, homeKind }: Needs,
  covered: District[],
): string {
  const asked =
    districts.priority === "must"
      ? formatDistricts(
          covered.filter(({ slug }) => districts.slugs.includes(slug)),
        )
      : "";
  const noun = countNoun(homeKind, count);
  return asked
    ? `Solo encontramos ${count} ${noun} en ${asked}.`
    : `Solo encontramos ${count} ${noun}.`;
}

export function mostExcluding({
  need,
  excluded,
  total,
}: Extract<ShortlistResult["result"], { status: "nothing_fits" }>): string {
  return `Lo que más descartó: ${needLabels[need]} (${excluded} de ${total}).`;
}
