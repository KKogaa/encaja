import type { AskedKind, Currency, Operation, Priority } from "./schema";

export const operationLabels: Record<Operation, string> = {
  rent: "Alquilar",
  buy: "Comprar",
};

export const priorityLabels: Record<Priority, string> = {
  must: "Obligatorio",
  nice: "Deseable",
};

export const currencyLabels: Record<Currency, string> = {
  PEN: "S/",
  USD: "US$",
};

export const askedKindLabels: Record<AskedKind, string> = {
  whole_home: "depa entero",
  room: "habitación",
  either: "depa entero o habitación",
};

const applianceLabels = {
  fridge: "Refrigeradora",
  washingMachine: "Lavadora",
} as const;

export const featureLabels = {
  balcony: "Balcón",
  parking: "Estacionamiento",
  petsAllowed: "Mascotas",
  furnished: "Amoblado",
  ...applianceLabels,
} as const;

export type Feature = keyof typeof featureLabels;
export type Appliance = keyof typeof applianceLabels;
export type Equipment = "furnished" | Appliance;

export const features = Object.keys(featureLabels) as Feature[];
const appliances = Object.keys(applianceLabels) as Appliance[];

export const equipmentLabel = "Equipamiento";
export const equipment: Equipment[] = ["furnished", ...appliances];

export function isEquipment(name: string): name is Equipment {
  return equipment.some((thing) => thing === name);
}

export function byFeature<Value>(
  value: (feature: Feature) => Value,
): Record<Feature, Value> {
  return Object.fromEntries(
    features.map((feature) => [feature, value(feature)]),
  ) as Record<Feature, Value>;
}

export function byAppliance<Value>(
  value: (noun: string) => Value,
): Record<Appliance, Value> {
  return Object.fromEntries(
    appliances.map((appliance) => [appliance, value(featureNoun(appliance))]),
  ) as Record<Appliance, Value>;
}

export function featureNoun(feature: Feature): string {
  return featureLabels[feature].toLowerCase();
}

export function nounList(nouns: string[]): string {
  const text = nouns.join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
