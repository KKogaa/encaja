import { formatMoney } from "@/modules/listings/fact-rows";
import { byAppliance } from "@/modules/needs/labels";
import type { Needs } from "@/modules/needs/schema";
import { missingFromCost } from "./explain-match";
import { matchConfig } from "./match-config";
import { checksForOrder, rankFacts, type RankFacts } from "./rank-listings";
import type { Check, Match, NeedKey } from "./schema";

const allowancePercent = matchConfig.maintenanceAllowanceShare * 100;
const orderLead = [
  "Primero, los que tienen menos de lo obligatorio por confirmar.",
  "Después, los que cumplen más de lo deseable.",
  "Entre iguales, el más barato.",
];
const nearestFirst = [
  `Entre iguales, por distancia, de ${matchConfig.distanceBandMeters} en ${matchConfig.distanceBandMeters} m, y luego el más barato.`,
  "Las distancias son en línea recta: caminando es más.",
];
const confirmedNearFirst = [
  "Primero, los que sabemos que quedan cerca.",
  "Luego, los que tienen menos de lo obligatorio por confirmar.",
];

function leadFor(near: Needs["near"]): string[] {
  const [fewestToConfirm = "", mostWishes = ""] = orderLead;
  if (!near) return orderLead;
  const start =
    near.priority === "must" ? confirmedNearFirst : [fewestToConfirm];
  return [...start, mostWishes, ...nearestFirst];
}

const maintenanceRule = `Si falta el mantenimiento pero el alquiler deja libre al menos el ${allowancePercent} % de tu máximo, lo ordenamos como si el mantenimiento costara eso.`;

export const orderExplanation = [...orderLead, maintenanceRule].join(" ");

export function orderExplanationFor(
  homeKind?: Needs["homeKind"],
  near?: Needs["near"],
): string {
  const lead = leadFor(near);
  if (homeKind === "room")
    return [
      ...lead,
      "Si falta el mantenimiento, lo ordenamos usando solo el alquiler.",
    ].join(" ");
  if (homeKind === "either")
    return [
      ...lead,
      `Si falta el mantenimiento, en depas enteros que dejan libre al menos el ${allowancePercent} % de tu máximo lo ordenamos con ese margen; en habitaciones usamos solo el alquiler.`,
    ].join(" ");
  return [...lead, maintenanceRule].join(" ");
}

type Ranked = { match: Match; place: number; facts: RankFacts };
type Phrase = (match: Match) => string;

const listFormat = new Intl.ListFormat("es-PE", { type: "conjunction" });

function overBudget({ cost, listing }: Match): string {
  const text = "cuesta más que tu máximo";
  return cost.status === "complete"
    ? text
    : `${text} (${missingFromCost(listing.facts)})`;
}

const notStatedPhrases: Record<NeedKey, Phrase> = {
  budget: ({ listing }) =>
    `cuánto cuesta al mes (${missingFromCost(listing.facts)})`,
  districts: () => "en qué distrito está",
  near: () => "si queda cerca del lugar que pediste",
  bedrooms: () => "cuántos dormitorios tiene",
  areaM2: () => "cuántos m² tiene",
  balcony: () => "si tiene balcón",
  parking: () => "si tiene estacionamiento",
  petsAllowed: () => "si acepta mascotas",
  furnished: () => "si está amoblado",
  ...byAppliance((noun) => () => `si tiene ${noun}`),
};

const notMetPhrases: Record<NeedKey, Phrase> = {
  budget: overBudget,
  districts: () => "está fuera de los distritos que pediste",
  near: () => "queda más lejos de lo que pediste",
  bedrooms: () => "tiene menos dormitorios de los que pediste",
  areaM2: () => "tiene menos área de la que pediste",
  balcony: () => "no tiene balcón",
  parking: () => "no tiene estacionamiento",
  petsAllowed: () => "no acepta mascotas",
  furnished: () => "no está amoblado",
  ...byAppliance((noun) => () => `no tiene ${noun}`),
};

function listed(
  match: Match,
  priority: Check["priority"],
  outcome: "broken" | "unknown",
): string {
  const phrases = outcome === "unknown" ? notStatedPhrases : notMetPhrases;
  return listFormat.format(
    match.checks
      .filter(
        (check) => check.priority === priority && check.outcome === outcome,
      )
      .map(({ need }) => phrases[need](match)),
  );
}

function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function comparable(a: Ranked, b: Ranked): boolean {
  return (
    a.facts.nearUnknown === b.facts.nearUnknown &&
    a.match.distanceBand === b.match.distanceBand &&
    a.facts.mustUnknown === b.facts.mustUnknown &&
    a.facts.niceMet === b.facts.niceMet &&
    a.facts.niceBroken === b.facts.niceBroken &&
    (a.match.assumedCost === undefined) === (b.match.assumedCost === undefined)
  );
}

function extraCost({ cost }: Match, first: Match): number | undefined {
  if (cost.status !== "complete" || first.cost.status !== "complete") return;
  return Math.round(cost.amount) - Math.round(first.cost.amount);
}

function costText({ match }: Ranked, first: Ranked): string {
  const amount = extraCost(match, first.match);
  if (amount === undefined || match.cost.status === "unknown") return "";
  if (amount === 0) return ` Cuesta lo mismo que el ${first.place}.º.`;
  const { currency } = match.cost;
  return ` Cuesta ${formatMoney({ amount, currency })} más que el ${first.place}.º.`;
}

function hasMustToConfirm({ checks }: Match): boolean {
  return checks.some(
    ({ priority, outcome }) => priority === "must" && outcome === "unknown",
  );
}

function meetsAll({ checks, wishesCountedAsMet }: Match): boolean {
  return (
    wishesCountedAsMet === undefined &&
    checks.every(({ outcome }) => outcome === "met")
  );
}

function firstMeetingAll(
  ranked: Ranked,
  others: Ranked[],
  homes: Ranked[],
): string {
  const { match, place } = ranked;
  const elsewhere = homes.filter(
    (home) =>
      meetsAll(home.match) && home.match.distanceBand !== match.distanceBand,
  );
  const [nearest] = elsewhere;
  if (nearest && nearest.place < place)
    return `Cumple todo lo que pediste, pero queda más lejos que el ${nearest.place}.º.`;
  if (nearest) return "Cumple todo lo que pediste y es de los más cercanos.";
  if (others.length === 0)
    return "Es el único de la lista que cumple todo lo que pediste.";
  const cheapest = others.every((other) => extraCost(other.match, match) !== 0);
  return cheapest
    ? "Cumple todo lo que pediste y es el más barato de los que lo cumplen."
    : "Cumple todo lo que pediste. Ninguno de los que lo cumplen cuesta menos.";
}

function waitingText(
  { match, facts }: Ranked,
  before: Ranked | undefined,
  isLast: boolean,
): string {
  const goesLast =
    isLast &&
    before !== undefined &&
    (before.facts.mustUnknown < facts.mustUnknown ||
      before.facts.nearUnknown < facts.nearUnknown);
  const checks = goesLast ? checksForOrder(match) : match.checks;
  const confirm = `falta confirmar ${listed({ ...match, checks }, "must", "unknown")}.`;
  const wishes = listed(match, "nice", "unknown");
  return [
    goesLast ? `Va al final: ${confirm}` : capitalised(confirm),
    wishes && `También falta saber ${wishes}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

function fulfilled({ checks }: Match): string {
  if (checks.some(({ priority }) => priority === "must"))
    return "Cumple lo obligatorio";
  return checks.some(({ outcome }) => outcome === "met")
    ? "Cumple parte de lo que pediste"
    : "";
}

function wishesText(match: Match): string {
  const start = fulfilled(match);
  const notMet = listed(match, "nice", "broken");
  const notStated = listed(match, "nice", "unknown");
  const met = [start, notMet].filter(Boolean).join(", pero ");
  return [
    met && `${capitalised(met)}.`,
    notStated && `Falta saber ${notStated}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

function reasonFor(ranked: Ranked, homes: Ranked[]): string {
  const index = ranked.place - 1;
  const group = homes.filter((other) => comparable(other, ranked));
  const [first = ranked, ...others] = group;
  const cost = first === ranked ? "" : costText(ranked, first);

  if (hasMustToConfirm(ranked.match)) {
    const isLast = ranked.place === homes.length;
    return waitingText(ranked, homes[index - 1], isLast) + cost;
  }
  if (!meetsAll(ranked.match)) return wishesText(ranked.match) + cost;
  return first === ranked
    ? firstMeetingAll(ranked, others, homes)
    : `Cumple todo lo que pediste.${cost}`;
}

export function rankReasons(matches: Match[]): string[] {
  const homes = matches.map((match, position) => ({
    match,
    place: position + 1,
    facts: rankFacts(match),
  }));
  return homes.map((ranked) => reasonFor(ranked, homes));
}
