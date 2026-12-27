import {
  currencyLabels,
  featureLabels,
  features,
  type Feature,
} from "@/modules/needs/labels";
import { homeKindLabel, isRoom } from "./home-kind";
import type { FactKey, Facts, Listing, Money } from "./schema";

export type FactRow = {
  label: string;
  value: string;
  detail?: string;
  missing: boolean;
};

export const notStated = "no indicado";

const factNames: Record<FactKey, string> = {
  rent: "alquiler",
  maintenance: "mantenimiento",
  areaM2: "área",
  bedrooms: "dormitorios",
  district: "distrito",
  balcony: "balcón",
  parking: "estacionamiento",
  petsAllowed: "mascotas",
  furnished: "amoblado",
  fridge: "refrigeradora",
  washingMachine: "lavadora",
  homeKind: "tipo de alquiler",
  bathroom: "baño",
  billsIncluded: "servicios incluidos",
  minimumStayMonths: "estadía mínima",
  maxOccupants: "máximo de ocupantes",
  currentHousemates: "personas que ya viven ahí",
  tenantPreference: "a quién se alquila",
};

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

export function moneyRow(label: string, money: Money | null): FactRow {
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

const bathroomLabels: Record<NonNullable<Facts["bathroom"]>, string> = {
  private: "Privado",
  shared: "Compartido",
};

const billsLabels: Record<NonNullable<Facts["billsIncluded"]>, string> = {
  all: "Sí",
  some: "Algunos",
  none: "No",
};

function stayValue(months: number | null): string | null {
  if (months === null) return null;
  return months === 1 ? "1 mes" : `${formatNumber(months)} meses`;
}

function occupantsValue(
  current: number | null,
  max: number | null,
): string | null {
  if (current !== null && max !== null)
    return `${formatNumber(current)} (máximo ${formatNumber(max)})`;
  if (current !== null) return formatNumber(current);
  if (max !== null) return `hasta ${formatNumber(max)}`;
  return null;
}

export const tenantLabel = "A quién se alquila";

export function tenantConditionText(
  preference: Facts["tenantPreference"],
): string | undefined {
  if (!preference || preference === "indistinto") return undefined;
  return preference;
}

export function roomFactEntries(facts: Facts): {
  label: string;
  keyName: string;
  value: string | null;
}[] {
  return [
    {
      label: "Servicios incluidos",
      keyName: "servicios incluidos",
      value: facts.billsIncluded ? billsLabels[facts.billsIncluded] : null,
    },
    {
      label: "Baño",
      keyName: "baño",
      value: facts.bathroom ? bathroomLabels[facts.bathroom] : null,
    },
    {
      label: "Amoblado",
      keyName: "amoblado",
      value: facts.furnished === null ? null : facts.furnished ? "Sí" : "No",
    },
    {
      label: "Mascotas",
      keyName: "mascotas",
      value:
        facts.petsAllowed === null ? null : facts.petsAllowed ? "Sí" : "No",
    },
    {
      label: "Estadía mínima",
      keyName: "estadía mínima",
      value: stayValue(facts.minimumStayMonths),
    },
    {
      label: "Personas en el depa",
      keyName: "personas en el depa",
      value: occupantsValue(facts.currentHousemates, facts.maxOccupants),
    },
    ...(facts.tenantPreference === "indistinto"
      ? [
          {
            label: tenantLabel,
            keyName: "a quién se alquila",
            value: "Indistinto",
          },
        ]
      : []),
  ];
}

export function detailRows({ maintenance, areaM2, bedrooms, homeKind }: Facts) {
  const rows = [
    maintenance === "included"
      ? row("Mantenimiento", "incluido")
      : moneyRow("Mantenimiento", maintenance),
    row("Área", areaM2 === null ? null : `${formatNumber(areaM2)} m²`),
  ];
  if (isRoom(homeKind)) return rows;
  return [...rows, row("Dormitorios", bedroomCount(bedrooms))];
}

export function featureRows(
  facts: Facts,
  shown: readonly Feature[] = features,
): FactRow[] {
  const [first, ...others] = shown.filter((feature) => facts[feature] === null);
  const stated = shown
    .filter((feature) => facts[feature] !== null)
    .map((feature) =>
      row(featureLabels[feature], facts[feature] ? "Sí" : "No"),
    );
  if (!first) return stated;
  const unstated = [
    featureLabels[first],
    ...others.map((feature) => factNames[feature]),
  ];
  return [...stated, row(unstated.join(", "), null)];
}

export function factRows(facts: Facts): FactRow[] {
  const kindRow = facts.homeKind
    ? [row("Qué se alquila", homeKindLabel(facts.homeKind))]
    : [];
  const rows = [
    ...kindRow,
    moneyRow("Alquiler al mes", facts.rent),
    ...detailRows(facts),
    row("Distrito", facts.district),
    ...featureRows(facts),
  ];
  return [
    ...rows.filter(({ missing }) => missing),
    ...rows.filter(({ missing }) => !missing),
  ];
}
