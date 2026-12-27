import type { Currency } from "@/modules/needs/schema";
import {
  amountOf,
  toBoolean,
  toMoney,
  toNumberOrNaN,
  toYesNo,
  type YesNo,
} from "./form-values";
import { saleFactsSchema, type SaleFacts } from "./sale-facts";

export const saleFeatures = [
  "parking",
  "balcony",
  "petsAllowed",
  "furnished",
] as const;

export type SaleFormValues = {
  propertyType: "" | "apartment" | "house";
  salePrice: string;
  priceCurrency: "" | Currency;
  maintenance: string;
  maintenanceCurrency: "" | Currency | "included";
  areaM2: string;
  builtAreaM2: string;
  bedrooms: string;
  ageYears: string;
  saleCondition: "" | "new" | "resale";
  district: string;
} & Record<(typeof saleFeatures)[number], YesNo>;

export type SaleProblem = { problem: string; field?: keyof SaleFacts };

const problems: Partial<Record<keyof SaleFacts, string>> = {
  salePrice: "El precio debe ser un número mayor que 0.",
  maintenance: "El mantenimiento debe ser un número mayor que 0.",
  areaM2: "El área debe ser un número mayor que 0.",
  builtAreaM2: "El área debe ser un número mayor que 0.",
  bedrooms: "Los dormitorios van en número entero: 0 o más.",
  ageYears: "La antigüedad va en años enteros: 0 o más.",
};

export function parseSaleFormValues(
  values: SaleFormValues,
  initial?: SaleFacts,
): { facts: SaleFacts } | SaleProblem {
  const parsed = saleFactsSchema.safeParse({
    address: initial?.address ?? null,
    propertyType: values.propertyType || null,
    salePrice: toMoney(values.salePrice, values.priceCurrency),
    maintenance:
      values.maintenanceCurrency === "included"
        ? "included"
        : toMoney(values.maintenance, values.maintenanceCurrency),
    areaM2: toNumberOrNaN(values.areaM2),
    builtAreaM2: toNumberOrNaN(values.builtAreaM2),
    ageYears: toNumberOrNaN(values.ageYears),
    saleCondition: values.saleCondition || null,
    bedrooms: toNumberOrNaN(values.bedrooms),
    district: values.district || null,
    balcony: toBoolean(values.balcony),
    parking: toBoolean(values.parking),
    petsAllowed: toBoolean(values.petsAllowed),
    furnished: toBoolean(values.furnished),
  });
  if (parsed.success) return { facts: parsed.data };
  const field = parsed.error.issues[0]?.path[0] as keyof SaleFacts;
  return { problem: problems[field] ?? "Revisa este dato.", field };
}

export function saleFormValues(facts?: SaleFacts): SaleFormValues {
  const maintenance = facts?.maintenance ?? null;
  const fee = maintenance === "included" ? null : maintenance;
  return {
    propertyType: facts?.propertyType ?? "",
    salePrice: amountOf(facts?.salePrice ?? null),
    priceCurrency: facts?.salePrice?.currency ?? "",
    maintenance: amountOf(fee),
    maintenanceCurrency:
      maintenance === "included" ? "included" : (fee?.currency ?? ""),
    areaM2: facts?.areaM2?.toString() ?? "",
    builtAreaM2: facts?.builtAreaM2?.toString() ?? "",
    bedrooms: facts?.bedrooms?.toString() ?? "",
    ageYears: facts?.ageYears?.toString() ?? "",
    saleCondition: facts?.saleCondition ?? "",
    district: facts?.district ?? "",
    balcony: toYesNo(facts?.balcony),
    parking: toYesNo(facts?.parking),
    petsAllowed: toYesNo(facts?.petsAllowed),
    furnished: toYesNo(facts?.furnished),
  };
}
