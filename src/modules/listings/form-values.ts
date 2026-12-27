import type { Currency } from "@/modules/needs/schema";
import type { Feature } from "@/modules/needs/labels";
import { asRoomFacts } from "./home-kind";
import { factsSchema, type Facts, type Money } from "./schema";

type YesNo = "" | "yes" | "no";
export type HomeKindChoice = "" | "whole_home" | "private_room" | "shared_room";

export type FormValues = {
  homeKind: HomeKindChoice;
  rent: string;
  rentCurrency: "" | Currency;
  maintenance: string;
  maintenanceCurrency: "" | Currency | "included";
  areaM2: string;
  bedrooms: string;
  district: string;
} & Record<Feature, YesNo>;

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

function toBoolean(choice: YesNo): boolean | null {
  return choice ? choice === "yes" : null;
}

function toYesNo(stated: boolean | null = null): YesNo {
  if (stated === null) return "";
  return stated ? "yes" : "no";
}

function toHomeKind(
  choice: HomeKindChoice,
  initial?: Facts,
): Facts["homeKind"] {
  if (choice) return choice;
  return initial?.homeKind === "shared_unclear" ? "shared_unclear" : null;
}

export function parseFormValues(
  values: FormValues,
  initial?: Facts,
): { facts: Facts } | Problem {
  const parsed = factsSchema.safeParse({
    ...initial,
    homeKind: toHomeKind(values.homeKind, initial),
    rent: toMoney(values.rent, values.rentCurrency),
    maintenance:
      values.maintenanceCurrency === "included"
        ? "included"
        : toMoney(values.maintenance, values.maintenanceCurrency),
    areaM2: toNumberOrNaN(values.areaM2),
    bedrooms: toNumberOrNaN(values.bedrooms),
    district: values.district || null,
    balcony: toBoolean(values.balcony),
    parking: toBoolean(values.parking),
    petsAllowed: toBoolean(values.petsAllowed),
    furnished: toBoolean(values.furnished),
  });
  if (parsed.success) return { facts: asRoomFacts(parsed.data) };
  const [issue] = parsed.error.issues;
  return {
    problem: String(issue?.message),
    field: issue?.path[0] as keyof Facts | undefined,
  };
}

function amountOf(money: Money | null): string {
  return money?.amount.toString() ?? "";
}

function choiceFromKind(kind: Facts["homeKind"] | undefined): HomeKindChoice {
  if (
    kind === "whole_home" ||
    kind === "private_room" ||
    kind === "shared_room"
  )
    return kind;
  return "";
}

export function formValues(facts?: Facts): FormValues {
  const maintenance = facts?.maintenance ?? null;
  const fee = maintenance === "included" ? null : maintenance;
  return {
    homeKind: choiceFromKind(facts?.homeKind),
    rent: amountOf(facts?.rent ?? null),
    rentCurrency: facts?.rent?.currency ?? "",
    maintenance: amountOf(fee),
    maintenanceCurrency:
      maintenance === "included" ? "included" : (fee?.currency ?? ""),
    areaM2: facts?.areaM2?.toString() ?? "",
    bedrooms: facts?.bedrooms?.toString() ?? "",
    district: facts?.district ?? "",
    balcony: toYesNo(facts?.balcony),
    parking: toYesNo(facts?.parking),
    petsAllowed: toYesNo(facts?.petsAllowed),
    furnished: toYesNo(facts?.furnished),
  };
}
