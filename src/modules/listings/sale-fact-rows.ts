import { featureLabels, featureNoun, nounList } from "@/modules/needs/labels";
import {
  computePricePerM2,
  saleTotalPrice,
} from "@/modules/shortlist/rank-sales";
import {
  pricePerM2Value,
  saleMaintenanceValue,
} from "@/modules/shortlist/sale-rows";
import { formatMoney, notStated, type FactRow } from "./fact-rows";
import { saleHeading, withDistrictAndPrice } from "./home-title";
import type { SaleFacts } from "./sale-facts";
import { saleFeatures } from "./sale-form-values";
import type { SaleListing } from "./sale-listing";

export function salePriceText({ salePrice }: SaleFacts): string {
  return salePrice ? formatMoney(salePrice) : notStated;
}

export function saleListingTitle(facts: SaleFacts): string {
  const price = facts.salePrice
    ? formatMoney(facts.salePrice)
    : "precio no indicado";
  return `En venta · ${withDistrictAndPrice(saleHeading(facts), facts.district, price)}`;
}

function row(label: string, value: string | null): FactRow {
  return { label, value: value ?? notStated, missing: value === null };
}

function pricePerM2(facts: SaleFacts): string | null {
  const currency = facts.salePrice?.currency;
  if (!currency) return null;
  const totalPrice = saleTotalPrice(facts, currency, null);
  return pricePerM2Value({
    pricePerM2: computePricePerM2(totalPrice, facts),
    listing: { facts },
  });
}

function areaValue(areaM2: number | null): string | null {
  return areaM2 === null ? null : `${areaM2.toLocaleString("es-PE")} m²`;
}

function bedroomsValue(bedrooms: number | null): string | null {
  return bedrooms === 0 ? "monoambiente" : (bedrooms?.toString() ?? null);
}

export function saleFactRows(facts: SaleFacts): FactRow[] {
  const stated = saleFeatures.filter((feature) => facts[feature] !== null);
  const unstated = saleFeatures.filter((feature) => facts[feature] === null);
  const rows = [
    row("Precio por m²", pricePerM2(facts)),
    row("Mantenimiento al mes", saleMaintenanceValue(facts)),
    row("Área total", areaValue(facts.areaM2)),
    row("Área construida", areaValue(facts.builtAreaM2)),
    row("Dormitorios", bedroomsValue(facts.bedrooms)),
    row(
      "Antigüedad",
      facts.ageYears === null ? null : `${facts.ageYears} años`,
    ),
    ...(facts.saleCondition
      ? [
          row(
            "Estado",
            facts.saleCondition === "new" ? "De estreno" : "De segunda",
          ),
        ]
      : []),
    ...stated.map((feature) =>
      row(featureLabels[feature], facts[feature] ? "Sí" : "No"),
    ),
    ...(unstated.length > 0
      ? [row(nounList(unstated.map(featureNoun)), null)]
      : []),
  ];
  return [
    ...rows.filter(({ missing }) => missing),
    ...rows.filter(({ missing }) => !missing),
  ];
}

export function saleProvidedNote({
  source,
  providedByRenter,
}: SaleListing): string | undefined {
  if (source.kind === "manual" || providedByRenter.length === 0) return;
  return "Corregido por ti.";
}
