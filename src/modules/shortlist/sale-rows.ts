import {
  formatMoney,
  notStated,
  type FactRow,
} from "@/modules/listings/fact-rows";
import type { SaleFacts } from "@/modules/listings/sale-facts";
import { featureLabels, nounList } from "@/modules/needs/labels";
import { formatArea, formatPerM2Amount } from "./rank-sales";
import type { SaleMatch, SaleNeedKey } from "./sale-schema";

export type SellerQuestion = {
  key: string;
  label: string;
  text: string;
  must: boolean;
};

type Ask = {
  key: string;
  label: string;
  need?: SaleNeedKey;
  text: (facts: SaleFacts) => string;
  missing: (facts: SaleFacts) => boolean;
  onlyIfAsked?: boolean;
};

const features = ["parking", "balcony", "petsAllowed", "furnished"] as const;

const featureQuestions: Record<(typeof features)[number], string> = {
  parking: "¿Incluye cochera o se vende aparte?",
  balcony: "¿Tiene balcón?",
  petsAllowed: "¿El edificio permite mascotas?",
  furnished: "¿Se entrega amoblado?",
};

const propertyTypeLabels = { apartment: "Depa", house: "Casa" };
const conditionLabels = { new: "De estreno", resale: "De segunda" };

const asks: Ask[] = [
  {
    key: "salePrice",
    label: "Precio de venta",
    need: "budget",
    text: () => "¿Cuál es el precio total?",
    missing: ({ salePrice }) => salePrice === null,
  },
  {
    key: "priceCurrency",
    label: "Moneda del precio",
    need: "budget",
    text: () => "¿El precio es en soles o en dólares?",
    missing: ({ salePrice }) => salePrice?.currency === null,
  },
  {
    key: "maintenance",
    label: "Mantenimiento",
    text: () => "¿Cuánto es al mes y qué incluye?",
    missing: ({ maintenance }) => maintenance === null,
  },
  {
    key: "maintenanceCurrency",
    label: "Moneda del mantenimiento",
    text: () => "¿Se paga en soles o en dólares?",
    missing: ({ maintenance }) =>
      maintenance !== "included" && maintenance?.currency === null,
  },
  {
    key: "area",
    label: "Área",
    need: "areaM2",
    text: () => "¿Cuántos m² tiene, totales y construidos?",
    missing: ({ areaM2, builtAreaM2 }) =>
      areaM2 === null && builtAreaM2 === null,
  },
  {
    key: "areaM2",
    label: "Área total",
    need: "areaM2",
    text: () => "¿Cuántos m² totales tiene?",
    missing: ({ areaM2, builtAreaM2 }) =>
      areaM2 === null && builtAreaM2 !== null,
  },
  {
    key: "builtAreaM2",
    label: "Área construida",
    text: () => "¿Cuántos m² construidos tiene?",
    missing: ({ areaM2, builtAreaM2 }) =>
      areaM2 !== null && builtAreaM2 === null,
  },
  {
    key: "bedrooms",
    label: "Dormitorios",
    need: "bedrooms",
    text: () => "¿Cuántos dormitorios tiene?",
    missing: ({ bedrooms }) => bedrooms === null,
  },
  {
    key: "district",
    label: "Distrito",
    need: "districts",
    text: () => "¿En qué distrito está?",
    missing: ({ district }) => district === null,
  },
  ...features.map((feature): Ask => ({
    key: feature,
    label: featureLabels[feature],
    need: feature,
    onlyIfAsked: feature !== "parking",
    text: () => featureQuestions[feature],
    missing: (facts) => facts[feature] === null,
  })),
  {
    key: "ageYears",
    label: "Antigüedad",
    text: ({ saleCondition }) =>
      saleCondition === "resale"
        ? "¿Cuántos años tiene?"
        : "¿Es de estreno o cuántos años tiene?",
    missing: ({ ageYears, saleCondition }) =>
      ageYears === null && saleCondition !== "new",
  },
  {
    key: "saleCondition",
    label: "Estado",
    text: () => "¿Es de estreno o de segunda?",
    missing: ({ saleCondition, ageYears }) =>
      saleCondition === null && ageYears !== null,
  },
  {
    key: "address",
    label: "Dirección",
    text: () => "¿Cuál es la dirección?",
    missing: ({ address }) => address === null,
  },
  {
    key: "propertyType",
    label: "Tipo",
    text: () => "¿Es un departamento o una casa?",
    missing: ({ propertyType }) => propertyType === null,
  },
];

export function saleKindLabel(propertyType: SaleFacts["propertyType"]): string {
  return propertyType ? propertyTypeLabels[propertyType] : "Tipo por confirmar";
}

export function saleTitle({ propertyType, district }: SaleFacts): string {
  const kind = saleKindLabel(propertyType);
  return district ? `${kind} en ${district}` : `${kind}, distrito no indicado`;
}

function areaPhrase({ areaM2, builtAreaM2 }: SaleFacts): string {
  if (areaM2 !== null) return `${formatArea(areaM2)} m² totales`;
  if (builtAreaM2 !== null) return `${formatArea(builtAreaM2)} m² construidos`;
  return "área no indicada";
}

function bedroomsPhrase({ bedrooms }: SaleFacts): string {
  if (bedrooms === null) return "dormitorios no indicados";
  if (bedrooms === 0) return "monoambiente";
  return bedrooms === 1 ? "1 dormitorio" : `${bedrooms} dormitorios`;
}

export function saleSummary(facts: SaleFacts): string {
  return `${areaPhrase(facts)} · ${bedroomsPhrase(facts)}`;
}

export function sellerQuestions({
  listing: { facts },
  checks,
  explanation: { unknowns },
}: SaleMatch): SellerQuestion[] {
  const askedNeeds = new Set(checks.map(({ need }) => need));
  const musts = new Set(
    unknowns
      .filter(({ priority }) => priority === "must")
      .map(({ need }) => need),
  );
  return asks
    .filter(
      ({ missing, need, onlyIfAsked }) =>
        missing(facts) && (!onlyIfAsked || askedNeeds.has(need!)),
    )
    .map(({ key, label, need, text }) => ({
      key,
      label,
      text: text(facts),
      must: need !== undefined && musts.has(need),
    }))
    .toSorted((a, b) => Number(b.must) - Number(a.must));
}

export function pricePerM2Value({
  pricePerM2,
  listing: { facts },
}: Pick<SaleMatch, "pricePerM2"> & {
  listing: Pick<SaleMatch["listing"], "facts">;
}): string | null {
  if (pricePerM2.status === "unknown") {
    const stated =
      facts.salePrice !== null && (facts.areaM2 ?? facts.builtAreaM2) !== null;
    return stated ? "sin calcular" : null;
  }
  const area = pricePerM2.areaKind === "total" ? "total" : "construida";
  return `${formatPerM2Amount(pricePerM2)} (área ${area})`;
}

export function saleMaintenanceValue({
  maintenance,
}: SaleFacts): string | null {
  if (maintenance === null) return null;
  return maintenance === "included" ? "incluido" : formatMoney(maintenance);
}

export function saleSizeRows({
  areaM2,
  builtAreaM2,
  bedrooms,
}: SaleFacts): FactRow[] {
  const area = areaM2 ?? builtAreaM2;
  const areaLabel = areaM2 === null ? "Área construida" : "Área total";
  const entries: [label: string, value: string | null][] = [
    [areaLabel, area === null ? null : `${formatArea(area)} m²`],
    [
      "Dormitorios",
      bedrooms === 0 ? "monoambiente" : (bedrooms?.toString() ?? null),
    ],
  ];
  return entries.flatMap(([label, value]) =>
    value === null ? [] : [{ label, value, missing: false }],
  );
}

export function saleOtherRows(match: SaleMatch): FactRow[] {
  const { facts } = match.listing;
  const { areaM2, builtAreaM2, ageYears, saleCondition } = facts;
  const asked = new Set(sellerQuestions(match).map(({ key }) => key));
  const entries: [key: string, label: string, value: string | null][] = [];
  if (areaM2 !== null && builtAreaM2 !== null)
    entries.push([
      "builtAreaM2",
      "Área construida",
      `${formatArea(builtAreaM2)} m²`,
    ]);
  entries.push([
    "saleCondition",
    "Estado",
    saleCondition && conditionLabels[saleCondition],
  ]);
  if (ageYears !== null || saleCondition !== "new")
    entries.push([
      "ageYears",
      "Antigüedad",
      ageYears === null ? null : ageYears === 1 ? "1 año" : `${ageYears} años`,
    ]);
  const explained = new Set<string>(
    match.checks
      .filter(({ outcome }) => outcome !== "unknown")
      .map(({ need }) => need),
  );
  for (const feature of features) {
    if (explained.has(feature)) continue;
    const value = facts[feature];
    entries.push([
      feature,
      featureLabels[feature],
      value === null ? null : value ? "Sí" : "No",
    ]);
  }
  if (match.listing.sharedBy === undefined)
    entries.push(["address", "Dirección", facts.address]);

  const stated = entries.flatMap(([, label, value]) =>
    value === null ? [] : [{ label, value, missing: false }],
  );
  const unstated = entries
    .filter(([key, , value]) => value === null && !asked.has(key))
    .map(([, label]) => label.toLowerCase());
  if (unstated.length === 0) return stated;
  return [
    ...stated,
    { label: nounList(unstated), value: notStated, missing: true },
  ];
}
