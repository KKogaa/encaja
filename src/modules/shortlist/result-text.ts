import { formatDistricts } from "@/modules/chat/missing-needs";
import type { District } from "@/modules/districts/schema";
import { formatMoney } from "@/modules/listings/fact-rows";
import type { Needs } from "@/modules/needs/schema";
import { needLabels } from "./labels";
import { maxDistanceText, ofPlace } from "./nearness";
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

function namesOf(slugs: string[], covered: District[]): string {
  return formatDistricts(covered.filter(({ slug }) => slugs.includes(slug)));
}

function whereText({ districts, near }: Needs, covered: District[]): string {
  const names =
    districts?.priority === "must" ? namesOf(districts.slugs, covered) : "";
  return [
    names && `en ${names}`,
    near?.priority === "must" && `cerca ${ofPlace(near)}`,
  ]
    .filter(Boolean)
    .join(" ");
}

function outOfReachText(
  { districts, near }: Needs,
  covered: District[],
): string {
  if (!districts || !near) return "";
  return `Todo lo que hay en ${namesOf(districts.slugs, covered)} queda a más de ${maxDistanceText(near)} ${ofPlace(near)}. Prueba sin elegir distrito.`;
}

export function noMatchText(
  needs: Needs,
  {
    districts: elsewhere,
    outOfReach,
  }: Pick<Alternatives, "districts" | "outOfReach">,
  covered: District[],
): string {
  const { budget, homeKind } = needs;
  if (outOfReach) return outOfReachText(needs, covered);
  const asked = whereText(needs, covered);
  if (homeKind === "room")
    return asked
      ? `No encontramos habitaciones ${asked}.`
      : "No encontramos habitaciones con lo que pediste.";
  if (homeKind === "either")
    return asked
      ? `No encontramos depas enteros ni habitaciones ${asked}.`
      : "No encontramos depas enteros ni habitaciones con lo que pediste.";
  const price = formatMoney({
    amount: budget.maxMonthly,
    currency: budget.currency,
  });
  const line = [
    "Ningún aviso encaja",
    asked,
    budget.priority === "must" && `hasta ${price}`,
  ]
    .filter(Boolean)
    .join(" ");
  const others = namesOf(
    elsewhere.map(({ slug }) => slug),
    covered,
  );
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
  needs: Needs,
  covered: District[],
): string {
  const asked = whereText(needs, covered);
  const noun = countNoun(needs.homeKind, count);
  return asked
    ? `Solo encontramos ${count} ${noun} ${asked}.`
    : `Solo encontramos ${count} ${noun}.`;
}

export function mostExcluding({
  need,
  excluded,
  total,
}: Extract<ShortlistResult["result"], { status: "nothing_fits" }>): string {
  return `Lo que más descartó: ${needLabels[need]} (${excluded} de ${total}).`;
}
