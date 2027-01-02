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

export function samePurchaseNeeds(a: PurchaseNeeds, b: PurchaseNeeds): boolean {
  return (
    a.budget.maxTotal === b.budget.maxTotal &&
    a.budget.currency === b.budget.currency &&
    a.budget.priority === b.budget.priority &&
    a.near?.place === b.near?.place &&
    a.near?.maxMeters === b.near?.maxMeters &&
    a.near?.priority === b.near?.priority &&
    a.districts?.priority === b.districts?.priority &&
    a.districts?.slugs.length === b.districts?.slugs.length &&
    (a.districts?.slugs ?? []).every(
      (slug, index) => slug === b.districts?.slugs[index],
    ) &&
    a.bedrooms?.min === b.bedrooms?.min &&
    a.bedrooms?.priority === b.bedrooms?.priority &&
    a.areaM2?.min === b.areaM2?.min &&
    a.areaM2?.priority === b.areaM2?.priority &&
    a.balcony?.priority === b.balcony?.priority &&
    a.parking?.priority === b.parking?.priority &&
    a.petsAllowed?.priority === b.petsAllowed?.priority
  );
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
