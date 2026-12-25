import {
  detailRows,
  featureRows,
  formatMoney,
  moneyRow,
  type FactRow,
} from "@/modules/listings/fact-rows";
import type { Facts, Money } from "@/modules/listings/schema";
import { features } from "@/modules/needs/labels";
import type { Currency } from "@/modules/needs/schema";
import { needLabels } from "./labels";
import type { Match, MonthlyCost } from "./schema";

export function costRow(cost: MonthlyCost): FactRow {
  const label = "Costo al mes";
  if (cost.status === "unknown")
    return { label, value: "sin calcular", missing: true };
  const { amount, currency } = cost;
  const value = formatMoney({ amount: Math.round(amount), currency });
  return cost.status === "complete"
    ? { label, value, missing: false }
    : { label, value: `${value} (incompleto)`, missing: true };
}

function pricesNotInCost(
  { rent, maintenance }: Facts,
  currency: Currency,
): FactRow[] {
  const prices: [string, Money | null][] = [["Alquiler", rent]];
  if (maintenance !== "included") prices.push(["Mantenimiento", maintenance]);
  return prices
    .filter(([, money]) => money?.currency !== currency)
    .map(([label, money]) => moneyRow(label, money));
}

export function matchRows(
  { listing, cost }: Match,
  currency: Currency,
): FactRow[] {
  return [costRow(cost), ...pricesNotInCost(listing.facts, currency)];
}

export function otherRows(match: Match, currency: Currency): FactRow[] {
  const { facts } = match.listing;
  const shown = new Set([
    ...matchRows(match, currency).map(({ label }) => label),
    ...match.checks.map(({ need }) => needLabels[need]),
  ]);
  const others = features.filter(
    (feature) => !match.checks.some(({ need }) => need === feature),
  );
  return [
    ...[moneyRow("Alquiler", facts.rent), ...detailRows(facts)].filter(
      ({ label }) => !shown.has(label),
    ),
    ...featureRows(facts, others),
  ];
}
