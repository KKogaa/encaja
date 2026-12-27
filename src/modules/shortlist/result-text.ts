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
  { budget, districts }: Needs,
  { districts: elsewhere }: Pick<Alternatives, "districts">,
  covered: District[],
): string {
  const named = (slugs: string[]) =>
    formatDistricts(covered.filter(({ slug }) => slugs.includes(slug)));
  const asked = districts.priority === "must" ? named(districts.slugs) : "";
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

export function mostExcluding({
  need,
  excluded,
  total,
}: Extract<ShortlistResult["result"], { status: "nothing_fits" }>): string {
  return `Lo que más descartó: ${needLabels[need]} (${excluded} de ${total}).`;
}
