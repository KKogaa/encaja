import { z } from "zod";
import type { Currency } from "@/modules/needs/schema";

export const maxRateAgeDays = 45;

const percentSchema = z.coerce.number().positive().max(100);
const dateSchema = z.iso.date();

export type MortgageRate =
  | { status: "current"; annualRate: number; date: string }
  | { status: "outdated"; date: string }
  | { status: "missing" };

function configured(currency: Currency) {
  return {
    rate:
      currency === "PEN"
        ? process.env.NEXT_PUBLIC_MORTGAGE_RATE_PEN
        : process.env.NEXT_PUBLIC_MORTGAGE_RATE_USD,
    date: process.env.NEXT_PUBLIC_MORTGAGE_RATE_DATE,
  };
}

export function mortgageRate(currency: Currency, today: string): MortgageRate {
  const { rate, date } = configured(currency);
  const annualRate = percentSchema.safeParse(rate);
  const published = dateSchema.safeParse(date);
  if (!annualRate.success || !published.success) return { status: "missing" };
  const ageDays =
    (Date.parse(today) - Date.parse(published.data)) / (24 * 60 * 60 * 1000);
  if (ageDays < 0) return { status: "missing" };
  if (ageDays > maxRateAgeDays)
    return { status: "outdated", date: published.data };
  return {
    status: "current",
    annualRate: annualRate.data,
    date: published.data,
  };
}
