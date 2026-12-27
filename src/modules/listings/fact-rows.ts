import {
  byAppliance,
  byFeature,
  currencyLabels,
  equipment,
  equipmentLabel,
  featureLabels,
  featureNoun,
  features,
  isEquipment,
  nounList,
  type Equipment,
  type Feature,
} from "@/modules/needs/labels";
import { homeKindLabel, isRoom } from "./home-kind";
import type { FactKey, Facts, Listing, Money } from "./schema";

export type FactRow = {
  label: string;
  value: string;
  lines?: string[];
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
  ...byFeature(featureNoun),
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

function yesNo(stated: boolean | null): string | null {
  if (stated === null) return null;
  return stated ? "Sí" : "No";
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
    ...equipment.map((thing) => ({
      label: featureLabels[thing],
      keyName: featureNoun(thing),
      value: yesNo(facts[thing]),
    })),
    {
      label: "Mascotas",
      keyName: "mascotas",
      value: yesNo(facts.petsAllowed),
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

const missingEquipment: Record<Equipment, string> = {
  furnished: "Sin amoblar",
  ...byAppliance((noun) => `Sin ${noun}`),
};

export function equipmentText(thing: Equipment, has: boolean): string {
  return has ? featureLabels[thing] : missingEquipment[thing];
}

function equipmentRow(facts: Facts, stated: Equipment[]): FactRow {
  const lines = stated.map((thing) =>
    equipmentText(thing, facts[thing] === true),
  );
  const value = nounList(lines.map((line) => line.toLowerCase()));
  return { ...row(equipmentLabel, value), lines };
}

function unstatedNames(unstated: Feature[]): string[] {
  const allEquipment = equipment.every((thing) => unstated.includes(thing));
  if (!allEquipment) return unstated.map(featureNoun);
  return [
    ...unstated.filter((name) => !isEquipment(name)).map(featureNoun),
    equipmentLabel.toLowerCase(),
  ];
}

export function featureRows(
  facts: Facts,
  shown: readonly Feature[] = features,
): FactRow[] {
  const stated = shown.filter((feature) => facts[feature] !== null);
  const unstated = shown.filter((feature) => facts[feature] === null);
  const statedEquipment = stated.filter(isEquipment);
  return [
    ...stated
      .filter((feature) => !isEquipment(feature))
      .map((feature) => row(featureLabels[feature], yesNo(facts[feature]))),
    ...(statedEquipment.length > 0
      ? [equipmentRow(facts, statedEquipment)]
      : []),
    ...(unstated.length > 0
      ? [row(nounList(unstatedNames(unstated)), null)]
      : []),
  ];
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
