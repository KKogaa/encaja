import { formatMoney, notStated } from "@/modules/listings/fact-rows";
import { assistantHomeTitle, saleHeading } from "@/modules/listings/home-title";
import { seenDay } from "@/modules/shortlist/match-item";
import { mostExcluding, rateText } from "@/modules/shortlist/result-text";
import {
  pricePerM2Value,
  saleMaintenanceValue,
  saleOtherRows,
  sellerQuestions,
} from "@/modules/shortlist/sale-rows";
import type {
  SaleMatch,
  SaleShortlistResult,
} from "@/modules/shortlist/sale-schema";
import {
  claimLines,
  linkLines,
  rowLines,
  siteOnlyText,
} from "./shortlist-text";

const totalPriceNote =
  "Cada precio total es lo que cuesta comprar la casa, no un alquiler mensual. No incluye alcabala ni gastos notariales.";

function totalPriceText({ totalPrice, listing }: SaleMatch): string {
  const published = listing.facts.salePrice;
  const asPublished = published ? formatMoney(published) : notStated;
  if (totalPrice.status === "unknown") return `Precio total: ${asPublished}`;
  const { amount, currency } = totalPrice;
  const total = formatMoney({ amount: Math.round(amount), currency });
  if (!published?.currency || published.currency === currency)
    return `Precio total: ${total}`;
  return `Precio total: ${total} (el aviso dice ${asPublished})`;
}

function saleHomeText(match: SaleMatch, position: number): string {
  const { listing, explanation } = match;
  const questions = sellerQuestions(match).map(
    ({ label, text, must }) =>
      `${label}${must ? " (obligatorio)" : ""}: ${notStated}. ${text}`,
  );
  const heading = saleHeading(listing.facts, { includeStreet: false });
  return [
    `${position + 1}. En venta: ${assistantHomeTitle(heading)}`,
    ...(listing.sharedBy ? [`Compartido por ${listing.sharedBy}`] : []),
    ...(match.unconfirmed && listing.lastSeenAt
      ? [`Visto por última vez el ${seenDay(listing.lastSeenAt)}`]
      : []),
    totalPriceText(match),
    `Precio por m²: ${pricePerM2Value(match) ?? notStated}`,
    `Mantenimiento al mes: ${saleMaintenanceValue(listing.facts) ?? notStated}`,
    ...claimLines("Por confirmar", explanation.unknowns),
    ...claimLines("Lo que cedes", explanation.tradeoffs),
    ...claimLines("Por qué encaja", explanation.reasons),
    ...(questions.length
      ? [`Preguntas para el vendedor: ${questions.join(" ")}`]
      : []),
    ...rowLines(saleOtherRows(match)),
    ...linkLines(listing.source, "precio"),
  ].join("\n");
}

function resultText({ rate, result }: SaleShortlistResult): string[] {
  switch (result.status) {
    case "no_listings":
      return ["No hay avisos en venta que podamos mostrar aquí."];
    case "nothing_fits":
      return [
        `Ningún aviso en venta encaja. ${mostExcluding(result)}`,
        rate === "unavailable" ? (rateText(rate) ?? "") : "",
      ].filter(Boolean);
    case "ranked":
      return [
        totalPriceNote,
        rateText(rate) ?? "",
        ...result.matches.map(saleHomeText),
      ].filter(Boolean);
  }
}

export function saleListText(
  sales: SaleShortlistResult,
  siteUrl: string,
): string {
  return [...resultText(sales), siteOnlyText(siteUrl)].join("\n\n");
}
