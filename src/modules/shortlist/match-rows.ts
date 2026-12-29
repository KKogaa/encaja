import {
  detailRows,
  featureRows,
  formatMoney,
  moneyRow,
  notStated,
  roomFactEntries,
  type FactRow,
} from "@/modules/listings/fact-rows";
import { isRoom } from "@/modules/listings/home-kind";
import type { Facts, Money } from "@/modules/listings/schema";
import { features } from "@/modules/needs/labels";
import type { Currency, Needs } from "@/modules/needs/schema";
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

export function askedRows({ listing: { facts }, checks }: Match): FactRow[] {
  const needs = new Set(checks.map(({ need }) => need));
  const shown = new Set([
    "Alquiler",
    "Mantenimiento",
    ...checks.map(({ need }) => needLabels[need]),
  ]);
  return [
    ...[moneyRow("Alquiler", facts.rent), ...detailRows(facts)].filter(
      ({ label }) => shown.has(label),
    ),
    ...featureRows(
      facts,
      features.filter((feature) => needs.has(feature)),
    ),
  ];
}

function roomOtherRows(
  match: Match,
  currency: Currency,
  shown: Set<string>,
): FactRow[] {
  const { facts } = match.listing;
  const checked = new Set(match.checks.map(({ need }) => need));
  const top: FactRow[] = [
    moneyRow("Alquiler", facts.rent),
    ...detailRows(facts),
  ].filter(({ label }) => !shown.has(label));
  const statedTop = top.filter(({ missing }) => !missing);
  const missingTop = top
    .filter(({ missing }) => missing)
    .map(({ label }) => label.toLowerCase());
  const entries = roomFactEntries(facts);
  const statedRoom: FactRow[] = entries
    .filter((entry) => entry.value !== null && !shown.has(entry.label))
    .map(({ label, value }) => ({
      label,
      value: value!,
      missing: false,
    }));
  const missingRoom = entries
    .filter((entry) => entry.value === null && !shown.has(entry.label))
    .map(({ keyName }) => keyName);
  const extraFeatures = (["balcony", "parking"] as const).filter(
    (feature) => !checked.has(feature) && facts[feature] !== null,
  );
  const missing = [...missingTop, ...missingRoom];
  const unstatedRow: FactRow[] =
    missing.length > 0
      ? [
          {
            label: `${missing[0]!.charAt(0).toUpperCase()}${missing[0]!.slice(1)}${missing.length > 1 ? `, ${missing.slice(1).join(", ")}` : ""}`,
            value: notStated,
            missing: true,
          },
        ]
      : [];
  return [
    ...statedTop,
    ...statedRoom,
    ...featureRows(facts, extraFeatures),
    ...unstatedRow,
  ];
}

function withUnclearKindRow(
  rows: FactRow[],
  facts: Facts,
  askedKind: Needs["homeKind"],
): FactRow[] {
  if (askedKind !== "either" || facts.homeKind !== null) return rows;
  const stated = rows.filter(({ missing }) => !missing);
  const missingNames = rows
    .filter(({ missing }) => missing)
    .map(({ label }) => `${label.charAt(0).toLowerCase()}${label.slice(1)}`);
  const label = ["Depa entero o habitación", ...missingNames].join(", ");
  return [...stated, { label, value: notStated, missing: true }];
}

export function withMissingAddress(rows: FactRow[]): FactRow[] {
  const last = rows.at(-1);
  if (!last || last.value !== notStated)
    return [...rows, { label: "Dirección", value: notStated, missing: true }];
  return [...rows.slice(0, -1), { ...last, label: `${last.label}, dirección` }];
}

export function otherRows(
  match: Match,
  currency: Currency,
  askedKind?: Needs["homeKind"],
): FactRow[] {
  const { facts } = match.listing;
  const shown = new Set([
    ...matchRows(match, currency).map(({ label }) => label),
    ...match.checks.map(({ need }) => needLabels[need]),
  ]);
  if (isRoom(facts.homeKind)) return roomOtherRows(match, currency, shown);
  const others = features.filter(
    (feature) => !match.checks.some(({ need }) => need === feature),
  );
  const rows = [
    ...[moneyRow("Alquiler", facts.rent), ...detailRows(facts)].filter(
      ({ label }) => !shown.has(label),
    ),
    ...featureRows(facts, others),
  ];
  return withUnclearKindRow(rows, facts, askedKind);
}
