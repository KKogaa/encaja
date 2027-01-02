import {
  districtFinder,
  officialNamer,
} from "@/modules/districts/find-district";
import type { District } from "@/modules/districts/schema";
import type { ExchangeRate } from "@/modules/exchange-rate/schema";
import { formatMoney, notStated } from "@/modules/listings/fact-rows";
import type { SaleFacts, SalePrice } from "@/modules/listings/sale-facts";
import type { Currency, PurchaseNeeds } from "@/modules/needs/schema";
import { needLabels } from "./labels";
import { matchConfig } from "./match-config";
import { convertMoney, toCents } from "./monthly-cost";
import {
  saleNeedKeySchema,
  type AreaKind,
  type PricePerM2,
  type SaleCheck,
  type SaleClaim,
  type SaleExplanation,
  type SaleHome,
  type SaleMatch,
  type SaleNeedKey,
  type SaleShortlistResult,
  type SaleTotalPrice,
} from "./sale-schema";
import { maxMatches } from "./schema";

type Outcome = SaleCheck["outcome"];
type SaleFeature = "balcony" | "parking" | "petsAllowed" | "furnished";
type ChosenArea = { areaM2: number; areaKind: AreaKind };

const dayMs = 24 * 60 * 60 * 1000;
const areaKindLabels: Record<AreaKind, string> = {
  total: "área total",
  built: "área construida",
};
const priceStatusOrder: Record<SaleTotalPrice["status"], number> = {
  known: 0,
  unknown: 1,
};
const saleFeatureTexts: Record<SaleFeature, { yes: string; no: string }> = {
  balcony: { yes: "Tiene balcón", no: "No tiene balcón" },
  parking: { yes: "Tiene estacionamiento", no: "No tiene estacionamiento" },
  petsAllowed: { yes: "Acepta mascotas", no: "No acepta mascotas" },
  furnished: { yes: "Está amoblado", no: "No está amoblado" },
};

function chooseArea({ areaM2, builtAreaM2 }: SaleFacts): ChosenArea | null {
  if (areaM2 !== null) return { areaM2, areaKind: "total" };
  if (builtAreaM2 !== null) return { areaM2: builtAreaM2, areaKind: "built" };
  return null;
}

export function isSaleUnconfirmed(
  lastSeenAt: Date | undefined,
  now: Date = new Date(),
): boolean {
  if (!lastSeenAt) return false;
  return (
    now.getTime() - lastSeenAt.getTime() >
    matchConfig.saleUnconfirmedAfterDays * dayMs
  );
}

export function saleTotalPrice(
  { salePrice }: SaleFacts,
  currency: Currency,
  rate: ExchangeRate | null,
): SaleTotalPrice {
  const amount = salePrice && convertMoney(salePrice, currency, rate);
  if (amount === null) return { status: "unknown" };
  return { status: "known", amount, currency };
}

function saleNeedsRate({ salePrice }: SaleFacts, target: Currency): boolean {
  return Boolean(salePrice?.currency && salePrice.currency !== target);
}

export function computePricePerM2(
  totalPrice: SaleTotalPrice,
  facts: SaleFacts,
): PricePerM2 {
  if (totalPrice.status === "unknown")
    return { status: "unknown", reason: "missing_price" };
  const area = chooseArea(facts);
  if (!area) return { status: "unknown", reason: "missing_area" };
  const raw = totalPrice.amount / area.areaM2;
  const rounded = toCents(raw);
  return {
    status: "known",
    amount: rounded > 0 ? rounded : raw,
    currency: totalPrice.currency,
    areaKind: area.areaKind,
    areaM2: area.areaM2,
  };
}

export function formatArea(areaM2: number): string {
  return areaM2.toLocaleString("es-PE");
}

export function formatPerM2Amount({
  amount,
  currency,
}: Extract<PricePerM2, { status: "known" }>): string {
  const rounded = Math.round(amount);
  return formatMoney({ amount: rounded > 0 ? rounded : amount, currency });
}

function formatPricePerM2(pricePerM2: PricePerM2): string {
  if (pricePerM2.status === "unknown") {
    const missing =
      pricePerM2.reason === "missing_area"
        ? "falta el área"
        : "falta el precio";
    return `Precio por m²: ${notStated} (${missing})`;
  }
  const price = formatPerM2Amount(pricePerM2);
  const area = formatArea(pricePerM2.areaM2);
  return `${price} por m² (${areaKindLabels[pricePerM2.areaKind]}: ${area} m²)`;
}

function formatSaleMaintenance(
  maintenance: SaleFacts["maintenance"],
): string | null {
  if (maintenance === null) return null;
  if (maintenance === "included") return "Mantenimiento: incluido";
  return `Mantenimiento mensual aparte: ${formatMoney(maintenance)}`;
}

function outcomeOf(met: boolean): Outcome {
  return met ? "met" : "broken";
}

function withinBudget(totalPrice: SaleTotalPrice, maxTotal: number): Outcome {
  if (totalPrice.status === "unknown") return "unknown";
  return outcomeOf(totalPrice.amount <= maxTotal);
}

function inDistricts(
  name: string | null,
  slugs: string[],
  findDistrict: (name: string) => District | undefined,
): Outcome {
  if (name === null) return "unknown";
  const district = findDistrict(name);
  return outcomeOf(district !== undefined && slugs.includes(district.slug));
}

function atLeast(value: number | null, min?: number): Outcome {
  if (value === null || min === undefined) return "unknown";
  return outcomeOf(value >= min);
}

function ifStated(value: boolean | null): Outcome {
  return value === null ? "unknown" : outcomeOf(value);
}

function checkSaleNeeds(
  needs: PurchaseNeeds,
  facts: SaleFacts,
  totalPrice: SaleTotalPrice,
  findDistrict: (name: string) => District | undefined,
): SaleCheck[] {
  const area = chooseArea(facts);
  const outcomes: Record<SaleNeedKey, Outcome> = {
    budget: withinBudget(totalPrice, needs.budget.maxTotal),
    districts: inDistricts(
      facts.district,
      needs.districts?.slugs ?? [],
      findDistrict,
    ),
    near: "unknown",
    bedrooms: atLeast(facts.bedrooms, needs.bedrooms?.min),
    areaM2: atLeast(area?.areaM2 ?? null, needs.areaM2?.min),
    balcony: ifStated(facts.balcony),
    parking: ifStated(facts.parking),
    petsAllowed: ifStated(facts.petsAllowed),
    furnished: ifStated(facts.furnished),
  };
  return saleNeedKeySchema.options.flatMap((need) => {
    const stated = needs[need];
    return stated
      ? [{ need, priority: stated.priority, outcome: outcomes[need] }]
      : [];
  });
}

function missingFromSalePrice(salePrice: SalePrice | null): string {
  if (salePrice === null) return `precio de venta ${notStated}`;
  if (salePrice.currency === null)
    return "moneda del precio de venta no indicada";
  return "falta el tipo de cambio";
}

function budgetText(
  needs: PurchaseNeeds,
  totalPrice: SaleTotalPrice,
): string | null {
  if (totalPrice.status === "unknown") return null;
  const { maxTotal, currency } = needs.budget;
  const difference = maxTotal - Math.round(totalPrice.amount);
  const gap = formatMoney({ amount: Math.abs(difference), currency });
  if (difference > 0) return `Cuesta ${gap} menos que tu máximo`;
  if (totalPrice.amount <= maxTotal) return "Cuesta justo tu máximo";
  const extra = difference === 0 ? "un poco" : gap;
  return `Cuesta ${extra} más que tu máximo`;
}

function districtText(
  needs: PurchaseNeeds,
  facts: SaleFacts,
  met: boolean,
): string | null {
  if (facts.district === null || !needs.districts) return null;
  if (needs.districts.slugs.length === 1)
    return met ? "Está en el distrito que pediste" : "Está en otro distrito";
  return met
    ? "Está en uno de los distritos que pediste"
    : "Está fuera de los distritos que pediste";
}

function bedroomsText(needs: PurchaseNeeds, facts: SaleFacts): string | null {
  if (facts.bedrooms === null || !needs.bedrooms) return null;
  const asked = `(pediste ${needs.bedrooms.min} o más)`;
  if (facts.bedrooms === 0) return `Es monoambiente ${asked}`;
  const noun = facts.bedrooms === 1 ? "dormitorio" : "dormitorios";
  return `Tiene ${facts.bedrooms} ${noun} ${asked}`;
}

function areaText(needs: PurchaseNeeds, facts: SaleFacts): string | null {
  const area = chooseArea(facts);
  if (!area || !needs.areaM2) return null;
  const shown = formatArea(area.areaM2);
  return `Tiene ${shown} m² de ${areaKindLabels[area.areaKind]} (pediste ${needs.areaM2.min} o más)`;
}

function featureText(facts: SaleFacts, feature: SaleFeature): string | null {
  if (facts[feature] === null) return null;
  return saleFeatureTexts[feature][facts[feature] ? "yes" : "no"];
}

function factText(
  check: SaleCheck,
  needs: PurchaseNeeds,
  facts: SaleFacts,
  totalPrice: SaleTotalPrice,
): string | null {
  switch (check.need) {
    case "budget":
      return budgetText(needs, totalPrice);
    case "districts":
      return districtText(needs, facts, check.outcome === "met");
    case "near":
      return null;
    case "bedrooms":
      return bedroomsText(needs, facts);
    case "areaM2":
      return areaText(needs, facts);
    default:
      return featureText(facts, check.need);
  }
}

const unmeasured = "todavía no la calculamos en casas en venta";

function missingText(need: SaleNeedKey, facts: SaleFacts): string {
  if (need === "budget") return missingFromSalePrice(facts.salePrice);
  return need === "near" ? unmeasured : notStated;
}

function unknownText(check: SaleCheck, facts: SaleFacts): string {
  const missing = missingText(check.need, facts);
  const label = needLabels[check.need];
  return check.priority === "must"
    ? `${label} (obligatorio): ${missing}`
    : `${label}: ${missing}`;
}

export function explainSaleMatch({
  needs,
  facts,
  totalPrice,
  pricePerM2,
  checks,
}: {
  needs: PurchaseNeeds;
  facts: SaleFacts;
  totalPrice: SaleTotalPrice;
  pricePerM2: PricePerM2;
  checks: SaleCheck[];
}): SaleExplanation {
  function toClaim(check: SaleCheck): SaleClaim[] {
    const text =
      check.outcome === "unknown"
        ? unknownText(check, facts)
        : factText(check, needs, facts, totalPrice);
    return text ? [{ need: check.need, priority: check.priority, text }] : [];
  }
  const unknowns = checks
    .filter(({ outcome }) => outcome === "unknown")
    .flatMap(toClaim);
  return {
    unknowns: [
      ...unknowns.filter(({ priority }) => priority === "must"),
      ...unknowns.filter(({ priority }) => priority === "nice"),
    ],
    tradeoffs: checks
      .filter(({ outcome }) => outcome === "broken")
      .flatMap(toClaim),
    reasons: checks.filter(({ outcome }) => outcome === "met").flatMap(toClaim),
    pricePerM2,
    pricePerM2Text: formatPricePerM2(pricePerM2),
    maintenanceText: formatSaleMaintenance(facts.maintenance),
  };
}

function count(
  checks: SaleCheck[],
  priority: SaleCheck["priority"],
  outcome: Outcome,
): number {
  return checks.filter(
    (check) => check.priority === priority && check.outcome === outcome,
  ).length;
}

function sortKeys({ checks, totalPrice }: SaleMatch): number[] {
  return [
    count(checks, "must", "unknown"),
    -count(checks, "nice", "met"),
    count(checks, "nice", "broken"),
    priceStatusOrder[totalPrice.status],
    totalPrice.status === "known" ? totalPrice.amount : 0,
  ];
}

function compareSaleMatches(a: SaleMatch, b: SaleMatch): number {
  const other = sortKeys(b);
  return (
    sortKeys(a)
      .map((key, position) => key - (other[position] ?? 0))
      .find((difference) => difference !== 0) ?? 0
  );
}

function isUnplaced({ listing }: SaleMatch, check: SaleCheck): boolean {
  return (
    check.need === "districts" &&
    check.outcome === "unknown" &&
    listing.sharedBy !== undefined
  );
}

function breaks(match: SaleMatch, need: SaleNeedKey): boolean {
  return match.checks.some(
    (check) =>
      check.need === need &&
      check.priority === "must" &&
      (check.outcome === "broken" || isUnplaced(match, check)),
  );
}

export type SaleSearch = {
  needs: PurchaseNeeds;
  listings: SaleHome[];
  districts: District[];
  rate: ExchangeRate | null;
  now?: Date;
  limit?: number;
};

export function assessSales({
  needs,
  listings,
  districts,
  rate,
  now = new Date(),
}: SaleSearch): { rate: SaleShortlistResult["rate"]; homes: SaleMatch[] } {
  const findDistrict = districtFinder(districts);
  const officialName = officialNamer(districts);
  const { currency } = needs.budget;
  const homes: SaleMatch[] = listings.map((listing) => {
    const district =
      listing.facts.district === null
        ? null
        : officialName(listing.facts.district);
    const facts = { ...listing.facts, district };
    const totalPrice = saleTotalPrice(facts, currency, rate);
    const pricePerM2 = computePricePerM2(totalPrice, facts);
    const checks = checkSaleNeeds(needs, facts, totalPrice, findDistrict);
    const explanation = explainSaleMatch({
      needs,
      facts,
      totalPrice,
      pricePerM2,
      checks,
    });
    return {
      listing: { ...listing, facts },
      totalPrice,
      pricePerM2,
      unconfirmed: isSaleUnconfirmed(listing.lastSeenAt, now),
      checks,
      explanation,
    };
  });
  const converts = listings.some(({ facts }) => saleNeedsRate(facts, currency));
  return { rate: converts ? (rate ?? "unavailable") : "not_needed", homes };
}

export function rankSales(search: SaleSearch): SaleShortlistResult {
  const { limit = maxMatches } = search;
  const { rate: usedRate, homes } = assessSales(search);
  const matches = homes
    .filter(
      (home) => !saleNeedKeySchema.options.some((need) => breaks(home, need)),
    )
    .toSorted(compareSaleMatches)
    .slice(0, limit);
  if (matches.length > 0)
    return { rate: usedRate, result: { status: "ranked", matches } };

  const [blocker] = saleNeedKeySchema.options
    .map((need) => ({
      need,
      excluded: homes.filter((home) => breaks(home, need)).length,
    }))
    .toSorted((a, b) => b.excluded - a.excluded);
  return {
    rate: usedRate,
    result: blocker?.excluded
      ? { status: "nothing_fits", ...blocker, total: homes.length }
      : { status: "no_listings" },
  };
}
