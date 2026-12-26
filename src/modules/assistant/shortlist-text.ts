import { creditCount, refusals } from "@/modules/credits/labels";
import { resultPrice, type Refusal } from "@/modules/credits/schema";
import type { FactRow } from "@/modules/listings/fact-rows";
import type { Currency } from "@/modules/needs/schema";
import {
  homesNotLoaded,
  homesNotLoadedUncharged,
} from "@/modules/shared-listings/labels";
import { matchRows, otherRows } from "@/modules/shortlist/match-rows";
import { mostExcluding, rateText } from "@/modules/shortlist/result-text";
import type { Claim, Match, ShortlistResult } from "@/modules/shortlist/schema";
import type { SavedResult } from "./spending";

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

function page(path: string, siteUrl: string): string {
  return new URL(path, siteUrl).href;
}

export function shortlistText(
  { rate, result }: ShortlistResult,
  currency: Currency,
  siteUrl: string,
): string {
  return [
    ...resultText({ rate, result }, currency),
    `Los avisos compartidos que no permiten asistentes solo se ven en ${page("/opciones", siteUrl)}`,
  ].join("\n\n");
}

export function needsMissingText(siteUrl: string): string {
  return `Primero, indica lo que necesitas en ${page("/necesidades", siteUrl)}`;
}

export function refusalText(
  refusal: Refusal,
  dailyLimit: number,
  siteUrl: string,
): string {
  const options = page("/opciones", siteUrl);
  const account = page("/cuenta", siteUrl);
  switch (refusal) {
    case "needs_credit": {
      const open = `Hay avisos que encajan. Verlos cuesta ${creditCount(resultPrice)}: ábrelos en ${options}`;
      return dailyLimit < resultPrice
        ? open
        : `${open} o permite que tu asistente use abrir_opciones.`;
    }
    case "daily_limit":
      return `${refusals.daily_limit} Su límite es de ${creditCount(dailyLimit)} al día. Puedes cambiarlo en ${account} o abrir tus opciones en ${options}. Lo que ya pagaste sigue gratis en ver_opciones.`;
    case "no_credits":
      return `${refusals.no_credits} Revisa tu saldo en ${account}`;
    case "alert_limit":
    case "busy":
      return refusals[refusal];
  }
}

export function savedText({ answer, createdAt }: SavedResult): string {
  const time = createdAt.toLocaleString("es-PE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Lima",
  });
  return `Resultado guardado el ${time}, sin otro cobro. No incluye cambios posteriores en tus necesidades o avisos.\n\n${answer}`;
}

export const notLoadedText = homesNotLoadedUncharged;

export function partialText(answer: string): string {
  return `${homesNotLoaded}\n\n${answer}`;
}

export const savedHidden =
  "Ese resultado guardado tiene avisos que ya no se pueden mostrar. No se cobró nada. Usa ver_opciones.";
