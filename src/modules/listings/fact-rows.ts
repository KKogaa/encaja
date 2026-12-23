import { currencyLabels } from "@/modules/needs/labels";
import type { FactKey, Facts, Listing, Money } from "./schema";

export type FactRow = { label: string; value: string; missing: boolean };

export const notStated = "no indicado";

const factNames: Record<FactKey, string> = {
  rent: "alquiler",
  maintenance: "mantenimiento",
  areaM2: "área",
  bedrooms: "dormitorios",
  district: "distrito",
};

/** Names the corrected facts. A typed listing needs no note: all of it is. */
export function providedNote({
  source,
  providedByRenter,
}: Listing): string | undefined {
  if (source.kind === "manual" || providedByRenter.length === 0) return;
  const names = providedByRenter.map((key) => factNames[key]).join(", ");
  return `Corregido por ti: ${names}.`;
}

function formatNumber(value: number): string {
  return value.toLocaleString("es-PE");
}

export function formatMoney({ amount, currency }: Money): string {
  return currency
    ? `${currencyLabels[currency]} ${formatNumber(amount)}`
    : `${formatNumber(amount)} (moneda no indicada)`;
}

function moneyRow(label: string, money: Money | null): FactRow {
  return {
    label,
    value: money ? formatMoney(money) : notStated,
    missing: !money?.currency,
  };
}

function row(label: string, value: string | null): FactRow {
  return { label, value: value ?? notStated, missing: value === null };
}

function bedroomCount(bedrooms: number | null): string | null {
  return bedrooms === 0 ? "monoambiente" : (bedrooms?.toString() ?? null);
}

export function detailRows({ maintenance, areaM2, bedrooms }: Facts) {
  return [
    maintenance === "included"
      ? row("Mantenimiento", "incluido")
      : moneyRow("Mantenimiento", maintenance),
    row("Área", areaM2 === null ? null : `${formatNumber(areaM2)} m²`),
    row("Dormitorios", bedroomCount(bedrooms)),
  ];
}

export function factRows(facts: Facts): FactRow[] {
  const rows = [
    moneyRow("Alquiler al mes", facts.rent),
    ...detailRows(facts),
    row("Distrito", facts.district),
  ];
  return [
    ...rows.filter(({ missing }) => missing),
    ...rows.filter(({ missing }) => !missing),
  ];
}
