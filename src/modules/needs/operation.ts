import { formatMoney } from "@/modules/listings/fact-rows";
import type { BudgetPeriod, ReadNeeds } from "./reading";
import type { Needs, Operation, PurchaseNeeds } from "./schema";

export function isMismatched(
  operation: Operation,
  period: BudgetPeriod | undefined,
): boolean {
  return period === (operation === "buy" ? "month" : "total");
}

export function mismatchQuestion(
  operation: Operation,
  stated: boolean,
  { currency, maxMonthly }: Needs["budget"],
): string {
  const chose = stated ? "Dijiste" : "Elegiste";
  const amount = formatMoney({ amount: maxMonthly, currency });
  const question =
    operation === "buy"
      ? `${chose} comprar, pero ${amount} al mes parece un alquiler. ¿Buscas alquilar hasta ${amount} al mes o comprar con un precio total?`
      : `${chose} alquilar, pero ${amount} parece un precio de venta. ¿Buscas comprar hasta ${amount} o alquilar con un presupuesto al mes?`;
  return `${question} Todavía no buscamos ni cobramos nada.`;
}

const rentalOnly = {
  furnished: "amoblado",
  fridge: "refrigeradora",
  washingMachine: "lavadora",
} as const;

const rentalOnlyKeys = Object.keys(rentalOnly) as (keyof typeof rentalOnly)[];

export function toPurchaseDraft({
  draft,
  ignored,
}: Pick<ReadNeeds, "draft" | "ignored">): {
  draft: Partial<PurchaseNeeds> & { operation: "buy" };
  ignored: string[];
} {
  const { budget, districts, near, bedrooms, areaM2 } = draft;
  const { balcony, parking, petsAllowed, homeKind } = draft;
  const dropped = [
    ...(homeKind ? ["una habitación"] : []),
    ...rentalOnlyKeys.filter((key) => draft[key]).map((key) => rentalOnly[key]),
  ];
  return {
    draft: {
      operation: "buy",
      ...(budget && {
        budget: {
          maxTotal: budget.maxMonthly,
          currency: budget.currency,
          priority: budget.priority,
        },
      }),
      ...(districts && { districts }),
      ...(near && { near }),
      ...(bedrooms && { bedrooms }),
      ...(areaM2 && { areaM2 }),
      ...(balcony && { balcony }),
      ...(parking && { parking }),
      ...(petsAllowed && { petsAllowed }),
    },
    ignored: [...ignored, ...dropped],
  };
}
