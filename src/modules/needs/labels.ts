import type { AskedKind, Currency, Priority } from "./schema";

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

export const featureLabels = {
  balcony: "Balcón",
  parking: "Estacionamiento",
  petsAllowed: "Mascotas",
  furnished: "Amoblado",
} as const;

export type Feature = keyof typeof featureLabels;

export const features = Object.keys(featureLabels) as Feature[];
