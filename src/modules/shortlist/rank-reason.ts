import { formatMoney } from "@/modules/listings/fact-rows";
import { missingFromCost } from "./explain-match";
import { rankFacts, type RankFacts } from "./rank-listings";
import type { Check, Match, NeedKey } from "./schema";

export const orderExplanation =
  "Primero, los que cumplen todo lo obligatorio sin nada por confirmar. Después, los que cumplen más de lo deseable. Entre iguales, el más barato.";

export type RankReason = { text: string; waits: boolean };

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
  bedrooms: () => "cuántos dormitorios tiene",
  areaM2: () => "cuántos m² tiene",
  balcony: () => "si tiene balcón",
  parking: () => "si tiene estacionamiento",
  petsAllowed: () => "si acepta mascotas",
  furnished: () => "si está amoblado",
};

const notMetPhrases: Record<NeedKey, Phrase> = {
  budget: overBudget,
  districts: () => "está fuera de los distritos que pediste",
  bedrooms: () => "tiene menos dormitorios de los que pediste",
  areaM2: () => "tiene menos área de la que pediste",
  balcony: () => "no tiene balcón",
  parking: () => "no tiene estacionamiento",
  petsAllowed: () => "no acepta mascotas",
  furnished: () => "no está amoblado",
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

function sameFacts(a: RankFacts, b: RankFacts): boolean {
  return (
    a.mustUnknown === b.mustUnknown &&
    a.niceMet === b.niceMet &&
    a.niceBroken === b.niceBroken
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

function meetsAll({ checks }: Match): boolean {
  return checks.every(({ outcome }) => outcome === "met");
}

function firstMeetingAll({ match }: Ranked, others: Ranked[]): string {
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
    before.facts.mustUnknown < facts.mustUnknown;
  const confirm = `falta confirmar ${listed(match, "must", "unknown")}.`;
  const wishes = listed(match, "nice", "unknown");
  return [
    goesLast ? `Va al final: ${confirm}` : capitalised(confirm),
    wishes && `También falta saber ${wishes}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

function fulfilled({ match, facts }: Ranked): string {
  if (match.checks.some(({ priority }) => priority === "must"))
    return "Cumple lo obligatorio";
  return facts.niceMet > 0 ? "Cumple parte de lo que pediste" : "";
}

function wishesText(ranked: Ranked): string {
  const start = fulfilled(ranked);
  const notMet = listed(ranked.match, "nice", "broken");
  const notStated = listed(ranked.match, "nice", "unknown");
  const met = [start, notMet].filter(Boolean).join(", pero ");
  return [
    met && `${capitalised(met)}.`,
    notStated && `Falta saber ${notStated}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

function reasonFor(ranked: Ranked, homes: Ranked[]): RankReason {
  const index = ranked.place - 1;
  const group = homes.filter(({ facts }) => sameFacts(facts, ranked.facts));
  const [first = ranked, ...others] = group;
  const cost = first === ranked ? "" : costText(ranked, first);

  if (ranked.facts.mustUnknown > 0) {
    const isLast = ranked.place === homes.length;
    const text = waitingText(ranked, homes[index - 1], isLast);
    return { text: text + cost, waits: true };
  }
  if (!meetsAll(ranked.match))
    return { text: wishesText(ranked) + cost, waits: false };
  const text =
    first === ranked
      ? firstMeetingAll(ranked, others)
      : `Cumple todo lo que pediste.${cost}`;
  return { text, waits: false };
}

export function rankReasons(matches: Match[]): RankReason[] {
  const homes = matches.map((match, position) => ({
    match,
    place: position + 1,
    facts: rankFacts(match),
  }));
  return homes.map((ranked) => reasonFor(ranked, homes));
}
