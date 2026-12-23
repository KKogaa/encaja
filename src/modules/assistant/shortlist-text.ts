import type { FactRow } from "@/modules/listings/fact-rows";
import type { Currency } from "@/modules/needs/schema";
import { matchRows, otherRows } from "@/modules/shortlist/match-rows";
import type { AssistantShortlist } from "@/modules/shortlist/own-shortlist";
import { mostExcluding, rateText } from "@/modules/shortlist/result-text";
import type { Claim, Match, ShortlistResult } from "@/modules/shortlist/schema";

function claimLines(title: string, claims: Claim[]): string[] {
  if (claims.length === 0) return [];
  return [`${title}: ${claims.map(({ text }) => text).join("; ")}`];
}

function rowLines(rows: FactRow[]): string[] {
  return rows.map(({ label, value }) => `${label}: ${value}`);
}

function homeText(match: Match, position: number, currency: Currency): string {
  const { listing, explanation } = match;
  const { url } = listing.source;
  return [
    `${position + 1}. ${listing.facts.district ?? "Distrito no indicado"}`,
    ...(listing.sharedBy ? [`Compartido por ${listing.sharedBy}`] : []),
    ...claimLines("Por confirmar", explanation.unknowns),
    ...rowLines(matchRows(match, currency)),
    ...claimLines("Lo que cedes", explanation.tradeoffs),
    ...claimLines("Por qué encaja", explanation.reasons),
    ...rowLines(otherRows(match, currency)),
    ...(url ? [`Aviso original: ${url}`] : []),
  ].join("\n");
}

function resultText(
  { rate, result }: ShortlistResult,
  currency: Currency,
): string[] {
  switch (result.status) {
    case "no_listings":
      return ["No hay avisos que podamos mostrar aquí."];
    case "nothing_fits":
      return [`Ninguno de estos avisos encaja. ${mostExcluding(result)}`];
    case "ranked":
      return [
        rateText(rate) ?? "",
        ...result.matches.map((match, position) =>
          homeText(match, position, currency),
        ),
      ].filter(Boolean);
  }
}

export function shortlistText(
  answer: AssistantShortlist,
  siteUrl: string,
): string {
  const options = new URL("/opciones", siteUrl).href;
  switch (answer.status) {
    case "needs_missing":
      return `Primero, indica lo que necesitas en ${new URL("/necesidades", siteUrl).href}`;
    case "needs_credit":
      return `Hay avisos que encajan. Aquí no se gastan créditos: ábrelos primero en ${options}`;
    case "shown":
      return [
        ...resultText(answer.shortlist, answer.needs.budget.currency),
        `Los avisos compartidos que no permiten asistentes solo se ven en ${options}`,
      ].join("\n\n");
  }
}
