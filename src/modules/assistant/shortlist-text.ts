import type { Charge } from "@/modules/credits/data";
import {
  balanceText,
  creditCount,
  noCredits,
  refinementCount,
} from "@/modules/credits/labels";
import { resultPrice, type Credits } from "@/modules/credits/schema";
import type { FactRow } from "@/modules/listings/fact-rows";
import type { Facts } from "@/modules/listings/schema";
import type { Currency } from "@/modules/needs/schema";
import {
  homesNotLoaded,
  homesNotLoadedUncharged,
} from "@/modules/shared-listings/labels";
import { formatPrice } from "@/modules/purchases/labels";
import { matchRows, otherRows } from "@/modules/shortlist/match-rows";
import { mostExcluding, rateText } from "@/modules/shortlist/result-text";
import type { Claim, Match, ShortlistResult } from "@/modules/shortlist/schema";
import { listCost } from "./cost-text";
import type { SavedResult } from "./spending";

function claimLines(title: string, claims: Claim[]): string[] {
  if (claims.length === 0) return [];
  return [`${title}: ${claims.map(({ text }) => text).join("; ")}`];
}

function rowLines(rows: FactRow[]): string[] {
  return rows.map(({ label, value }) => `${label}: ${value}`);
}

function kindLines(kind: Facts["homeKind"]): string[] {
  switch (kind) {
    case "whole_home":
      return [];
    case "private_room":
      return ["Habitación privada"];
    case "shared_room":
      return ["Habitación compartida"];
    case "shared_unclear":
    case null:
      return ["Tipo por confirmar"];
  }
}

function homeText(match: Match, position: number, currency: Currency): string {
  const { listing, explanation } = match;
  const { url } = listing.source;
  return [
    `${position + 1}. ${listing.facts.district ?? "Distrito no indicado"}`,
    ...kindLines(listing.facts.homeKind),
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

export type Funds = {
  balance: number;
  dailyLimit: number;
  limitUsed: boolean;
  includedChanges: number;
  priceFrom?: number;
};

function howToOpen(
  { balance, dailyLimit, limitUsed, priceFrom }: Funds,
  siteUrl: string,
): string {
  const options = page("/opciones", siteUrl);
  if (balance < resultPrice) {
    if (priceFrom === undefined) return noCredits;
    return `${noCredits} Puedes comprar desde ${formatPrice(priceFrom)} en ${page("/creditos", siteUrl)}`;
  }
  const left = balanceText(balance);
  if (dailyLimit < resultPrice)
    return `${left} Tu asistente no puede gastar créditos: ábrela en ${options}`;
  if (limitUsed)
    return `${left} Tu asistente ya gastó su límite de hoy, ${creditCount(dailyLimit)}: ábrela en ${options} o cambia el límite en ${page("/cuenta", siteUrl)}`;
  return `${left} Pregunta antes de abrirla con abrir_opciones, o ábrela en ${options}`;
}

export function mustPayText(funds: Funds, siteUrl: string): string {
  return `Hay avisos que encajan. ${listCost("La", funds.includedChanges)} ${howToOpen(funds, siteUrl)}`;
}

export const alreadyPaidText = "Gratis: ya pagaste esta lista.";

export const uncharged = "No se cobró nada.";

function freeChangesLeft(left: number): string {
  return left === 1
    ? "Te queda 1 ajuste gratis."
    : `Te quedan ${refinementCount(left)} gratis.`;
}

export function chargeText(
  charge: Charge,
  { balance, freeRefinements, refinementsPerCredit }: Credits,
): string {
  if (charge === "refinement")
    return freeRefinements
      ? `Gratis: usó 1 ajuste. ${freeChangesLeft(freeRefinements)}`
      : "Gratis: usó tu último ajuste.";
  const includes = refinementsPerCredit
    ? `Incluye ${refinementCount(refinementsPerCredit)}.`
    : "";
  return [
    `Se cobró ${creditCount(resultPrice)}.`,
    includes,
    balanceText(balance),
  ]
    .filter(Boolean)
    .join(" ");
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
