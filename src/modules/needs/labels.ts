import type { Currency, Priority } from "./schema";

export const priorityLabels: Record<Priority, string> = {
  must: "Imprescindible",
  nice: "Deseable",
};

export const currencyLabels: Record<Currency, string> = {
  PEN: "Soles (S/)",
  USD: "Dólares (US$)",
};

export const currencySymbols: Record<Currency, string> = {
  PEN: "S/",
  USD: "US$",
};

export const featureLabels = {
  balcony: "Balcón",
  parking: "Estacionamiento",
  petsAllowed: "Acepta mascotas",
  furnished: "Amoblado",
} as const;

export type Feature = keyof typeof featureLabels;

export const features = Object.keys(featureLabels) as Feature[];
