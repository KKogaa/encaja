import type { Currency } from "@/modules/needs/schema";
import { factsSchema, type Facts, type Money } from "./schema";

export type FormValues = {
  rent: string;
  rentCurrency: "" | Currency;
  maintenance: string;
  maintenanceCurrency: "" | Currency | "included";
  areaM2: string;
  bedrooms: string;
  district: string;
};

export type Problem = { problem: string; field?: keyof Facts };

const dotDecimalPattern = /^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/;

function toNumberOrNaN(text: string): number | null {
  const typed = text.trim();
  if (!typed) return null;
  return dotDecimalPattern.test(typed)
    ? Number(typed.replaceAll(",", ""))
    : NaN;
}

function toMoney(text: string, currency: "" | Currency) {
  const amount = toNumberOrNaN(text);
  return amount === null ? null : { amount, currency: currency || null };
}

export function parseFormValues(
  values: FormValues,
): { facts: Facts } | Problem {
  const parsed = factsSchema.safeParse({
    rent: toMoney(values.rent, values.rentCurrency),
    maintenance:
      values.maintenanceCurrency === "included"
        ? "included"
        : toMoney(values.maintenance, values.maintenanceCurrency),
    areaM2: toNumberOrNaN(values.areaM2),
    bedrooms: toNumberOrNaN(values.bedrooms),
    district: values.district || null,
  });
  if (parsed.success) return { facts: parsed.data };
  const [issue] = parsed.error.issues;
  return {
    problem: String(issue?.message),
    field: issue?.path[0] as keyof Facts | undefined,
  };
}

function amountOf(money: Money | null): string {
  return money?.amount.toString() ?? "";
}

export function formValues(facts?: Facts): FormValues {
  const maintenance = facts?.maintenance ?? null;
  const fee = maintenance === "included" ? null : maintenance;
  return {
    rent: amountOf(facts?.rent ?? null),
    rentCurrency: facts?.rent?.currency ?? "",
    maintenance: amountOf(fee),
    maintenanceCurrency:
      maintenance === "included" ? "included" : (fee?.currency ?? ""),
    areaM2: facts?.areaM2?.toString() ?? "",
    bedrooms: facts?.bedrooms?.toString() ?? "",
    district: facts?.district ?? "",
  };
}
