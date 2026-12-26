import type { District } from "@/modules/districts/schema";
import type { Needs } from "@/modules/needs/schema";

export type MissingNeed = "budget" | "districts";

export function missingNeeds(draft: Partial<Needs>): MissingNeed[] {
  const missing: MissingNeed[] = [];
  if (!draft.budget) missing.push("budget");
  if (!draft.districts?.slugs.length) missing.push("districts");
  return missing;
}

const listFormat = new Intl.ListFormat("es-PE", { type: "conjunction" });

export function formatDistricts(covered: District[]): string {
  const names = covered.map(({ name }) => name);
  return listFormat.format(names);
}
export function questionFor(
  missing: MissingNeed[],
  _covered: District[],
  asked: string | null | undefined,
  maxQuestionLength: number,
): string | undefined {
  const cleanAsked = asked?.trim().slice(0, maxQuestionLength) || undefined;
  const hasBudget = missing.includes("budget");
  const hasDistricts = missing.includes("districts");

  if (hasBudget && hasDistricts) {
    return cleanAsked
      ? "¿Cuánto puedes pagar al mes (en soles o en dólares) y en qué distrito?"
      : "¿Cuánto puedes pagar al mes y en qué distrito?";
  }
  if (hasBudget) {
    return cleanAsked
      ? "¿Cuánto puedes pagar al mes, como máximo: en soles o en dólares?"
      : "¿Cuánto puedes pagar al mes, como máximo?";
  }
  if (hasDistricts) {
    return "¿En qué distrito? Cubrimos los distritos de Lima Metropolitana.";
  }
  return cleanAsked;
}

export function incompleteMessage(missing: MissingNeed[]): string {
  if (missing.includes("budget") && missing.includes("districts"))
    return "Aún nos falta tu presupuesto y el distrito.";
  if (missing.includes("budget")) return "Aún nos falta tu presupuesto.";
  return "Aún nos falta el distrito.";
}
