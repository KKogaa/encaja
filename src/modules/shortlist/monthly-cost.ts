import type { ExchangeRate } from "@/modules/exchange-rate/schema";
import type { Facts, Money } from "@/modules/listings/schema";
import type { Currency } from "@/modules/needs/schema";
import type { MonthlyCost } from "./schema";

export function toCents(amount: number): number {
  return Math.round(amount * 100) / 100;
}

export function convertMoney(
  { amount, currency }: Money,
  target: Currency,
  rate: ExchangeRate | null,
): number | null {
  if (currency === target) return amount;
  if (!currency || !rate) return null;
  return toCents(
    target === "PEN"
      ? amount * rate.solesPerDollar
      : amount / rate.solesPerDollar,
  );
}

export function needsRate(
  { rent, maintenance }: Facts,
  target: Currency,
): boolean {
  const fee = maintenance === "included" ? null : maintenance;
  return [rent, fee].some(
    (money) => money?.currency && money.currency !== target,
  );
}

export function monthlyCost(
  { rent, maintenance }: Facts,
  currency: Currency,
  rate: ExchangeRate | null,
): MonthlyCost {
  const amount = rent && convertMoney(rent, currency, rate);
  if (amount === null) return { status: "unknown" };
  if (maintenance === "included")
    return { status: "complete", amount, currency };
  const fee = maintenance && convertMoney(maintenance, currency, rate);
  return fee === null
    ? { status: "incomplete", amount, currency }
    : { status: "complete", amount: toCents(amount + fee), currency };
}
