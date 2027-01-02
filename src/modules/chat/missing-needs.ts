import type { District } from "@/modules/districts/schema";
import type { DraftNeeds } from "@/modules/needs/reading";
import type { Operation } from "@/modules/needs/schema";

export type MissingNeed = "budget" | "districts";

export function missingNeeds(draft: DraftNeeds): MissingNeed[] {
  const missing: MissingNeed[] = [];
  if (!draft.budget) missing.push("budget");
  if (!draft.near && !draft.districts?.slugs.length) missing.push("districts");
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
  operation: Operation = "rent",
): string | undefined {
  const cleanAsked = asked?.trim().slice(0, maxQuestionLength) || undefined;
  const hasBudget = missing.includes("budget");
  const hasDistricts = missing.includes("districts");

  if (hasBudget && operation === "buy")
    return hasDistricts
      ? "¿Cuál es el precio total máximo (en soles o en dólares) y en qué distrito?"
      : "¿Cuál es el precio total máximo, en soles o en dólares?";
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

export function incompleteMessage(
  missing: MissingNeed[],
  operation: Operation = "rent",
): string {
  const budget =
    operation === "buy" ? "el precio total máximo" : "tu presupuesto";
  if (missing.includes("budget") && missing.includes("districts"))
    return `Aún nos falta ${budget} y el distrito.`;
  if (missing.includes("budget")) return `Aún nos falta ${budget}.`;
  return "Aún nos falta el distrito.";
}
