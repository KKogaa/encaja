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

/** A dot marks decimals; commas are only accepted between thousands. */
const numberPattern = /^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/;

/** Empty is unknown; anything that is not a number fails validation. */
function toNumber(text: string): number | null {
  const typed = text.trim();
  if (!typed) return null;
  return numberPattern.test(typed) ? Number(typed.replaceAll(",", "")) : NaN;
}

function toMoney(text: string, currency: "" | Currency) {
  const amount = toNumber(text);
  return amount === null ? null : { amount, currency: currency || null };
}

export function parseFormValues(
  values: FormValues,
): { facts: Facts } | { problem: string } {
  const parsed = factsSchema.safeParse({
    rent: toMoney(values.rent, values.rentCurrency),
    maintenance:
      values.maintenanceCurrency === "included"
        ? "included"
        : toMoney(values.maintenance, values.maintenanceCurrency),
    areaM2: toNumber(values.areaM2),
    bedrooms: toNumber(values.bedrooms),
    district: values.district || null,
  });
  return parsed.success
    ? { facts: parsed.data }
    : { problem: String(parsed.error.issues[0]?.message) };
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
