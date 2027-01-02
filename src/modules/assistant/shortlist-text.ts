import type { Charge } from "@/modules/credits/data";
import {
  balanceText,
  creditCount,
  listCount,
  noCredits,
} from "@/modules/credits/labels";
import { resultPrice } from "@/modules/credits/schema";
import {
  formatMoney,
  tenantConditionText,
  type FactRow,
} from "@/modules/listings/fact-rows";
import { isRoom } from "@/modules/listings/home-kind";
import type { Facts, SharedSource } from "@/modules/listings/schema";
import type { Currency, Needs, Operation } from "@/modules/needs/schema";
import {
  homesNotLoaded,
  homesNotLoadedUncharged,
} from "@/modules/shared-listings/labels";
import { matchRows, otherRows } from "@/modules/shortlist/match-rows";
import { mostExcluding, rateText } from "@/modules/shortlist/result-text";
import type { Claim, Match, ShortlistResult } from "@/modules/shortlist/schema";
import { listCost } from "./cost-text";
import type { SavedResult } from "./spending";

export function claimLines(
  title: string,
  claims: Pick<Claim, "text">[],
): string[] {
  if (claims.length === 0) return [];
  return [`${title}: ${claims.map(({ text }) => text).join("; ")}`];
}

export function linkLines(
  { url, adverts }: SharedSource,
  priceName: string,
): string[] {
  if (adverts)
    return adverts.map(({ site, url, price }) => {
      const stated = price ? ` (${priceName} ${formatMoney(price)})` : "";
      return `Aviso en ${site}: ${url}${stated}`;
    });
  return url ? [`Aviso original: ${url}`] : [];
}

export function rowLines(rows: FactRow[]): string[] {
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

function homeText(
  match: Match,
  position: number,
  currency: Currency,
  askedKind?: Needs["homeKind"],
): string {
  const { listing, explanation } = match;
  const condition = isRoom(listing.facts.homeKind)
    ? tenantConditionText(listing.facts.tenantPreference)
    : undefined;
  return [
    `${position + 1}. ${listing.facts.district ?? "Distrito no indicado"}`,
    ...kindLines(listing.facts.homeKind),
    ...(listing.sharedBy ? [`Compartido por ${listing.sharedBy}`] : []),
    ...claimLines("Por confirmar", explanation.unknowns),
    ...rowLines(matchRows(match, currency)),
    ...claimLines("Lo que cedes", explanation.tradeoffs),
    ...claimLines("Por qué encaja", explanation.reasons),
    ...(condition ? [`El aviso pide: ${condition}`] : []),
    ...rowLines(otherRows(match, currency, askedKind)),
    ...linkLines(listing.source, "alquiler"),
  ].join("\n");
}

function resultText(
  { rate, result }: ShortlistResult,
  currency: Currency,
  askedKind?: Needs["homeKind"],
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
          homeText(match, position, currency, askedKind),
        ),
      ].filter(Boolean);
  }
}

function page(path: string, siteUrl: string): string {
  return new URL(path, siteUrl).href;
}

export function siteOnlyText(siteUrl: string): string {
  return `Los avisos compartidos que no permiten asistentes solo se ven en ${page("/opciones", siteUrl)}`;
}

export function otherOperationText(saved: Operation, siteUrl: string): string {
  const needs = page("/necesidades", siteUrl);
  if (saved === "buy")
    return [
      "Tu búsqueda guardada es de compra, así que no hay alquileres que mostrar. No se cobró nada.",
      'Para ver casas en venta, vuelve a llamar con operacion "compra".',
      `Cambiar a alquiler en necesidades: ${needs}`,
    ].join("\n");
  return [
    "Tu búsqueda guardada es de alquiler, así que no hay casas en venta que mostrar. No se cobró nada.",
    `Cambiar a compra en necesidades: ${needs}`,
  ].join("\n");
}

export function shortlistText(
  { rate, result }: ShortlistResult,
  currency: Currency,
  siteUrl: string,
  askedKind?: Needs["homeKind"],
): string {
  return [
    ...resultText({ rate, result }, currency, askedKind),
    siteOnlyText(siteUrl),
  ].join("\n\n");
}

export function needsMissingText(siteUrl: string): string {
  return `Primero, indica lo que necesitas en ${page("/necesidades", siteUrl)}`;
}

export type Funds = {
  balance: number;
  dailyLimit: number;
  limitUsed: boolean;
  listsLeft: number;
  listsPerCredit: number;
};

function howToOpen(
  { balance, dailyLimit, limitUsed, listsLeft }: Funds,
  siteUrl: string,
): string {
  const options = page("/opciones", siteUrl);
  const left = balanceText(balance);
  if (listsLeft > 0)
    return `${left} Pregunta antes de abrirla con abrir_opciones, o ábrela con el precio del sitio en ${options}`;
  if (balance < resultPrice) return noCredits;
  if (dailyLimit < resultPrice)
    return `${left} Tu asistente no puede gastar créditos: ábrela en ${options}`;
  if (limitUsed)
    return `${left} Tu asistente ya gastó su límite de hoy, ${creditCount(dailyLimit)}: ábrela en ${options} o cambia el límite en ${page("/cuenta", siteUrl)}`;
  return `${left} Pregunta antes de abrirla con abrir_opciones, o ábrela en ${options}`;
}

function openingCost({ listsLeft, listsPerCredit }: Funds): string {
  if (listsLeft === 1)
    return "Abrirla usa tu última lista, sin cobrar créditos.";
  if (listsLeft > 1)
    return `Abrirla usa 1 de tus ${listCount(listsLeft)}, sin cobrar créditos.`;
  return listCost("La", listsPerCredit);
}

export function mustPayText(funds: Funds, siteUrl: string): string {
  return `Hay avisos que encajan. ${openingCost(funds)} ${howToOpen(funds, siteUrl)}`;
}

export const alreadyPaidText = "Gratis: ya pagaste esta lista.";

export const uncharged = "No se cobró nada.";

function listsLeftText(left: number): string {
  if (left === 0) return "";
  return left === 1 ? "Te queda 1 lista." : `Te quedan ${listCount(left)}.`;
}

export function chargeText(
  charge: Charge,
  {
    balance,
    listsLeft,
    listsPerCredit,
  }: Pick<Funds, "balance" | "listsLeft" | "listsPerCredit">,
): string {
  if (charge === "refinement")
    return listsLeft
      ? `Gratis: usó 1 lista. ${listsLeftText(listsLeft)}`
      : "Gratis: usó tu última lista.";
  return [
    `Se cobró ${creditCount(resultPrice)}, que paga ${listCount(listsPerCredit)}.`,
    listsLeftText(listsLeft),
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
