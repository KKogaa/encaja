import { districtFinder } from "@/modules/districts/find-district";
import type { District } from "@/modules/districts/schema";
import { withKind } from "@/modules/needs/home-kind";
import type { Feature } from "@/modules/needs/labels";
import type {
  Currency,
  Needs,
  Priority,
  PurchaseNeeds,
} from "@/modules/needs/schema";
import type {
  AdjustRequest,
  NeedChange,
  PurchaseAdjustRequest,
  PurchaseNeedChange,
} from "./adjust-request";

type AnyChange = NeedChange | PurchaseNeedChange;
type Step<T> = { needs: T; note?: string };
type Minimum = "areaM2" | "bedrooms";
type SharedNeeds = Pick<Needs, "districts" | "near" | "areaM2" | "bedrooms"> &
  Partial<Record<Feature, { priority: Priority }>>;

const directions = { lower: -1, higher: 1 };

function direction({ action }: AnyChange): number {
  return action === "lower" || action === "higher" ? directions[action] : 0;
}

function budgetTarget(
  currentAmount: number,
  currency: Currency,
  change: AnyChange,
  stepShare: number,
): number | { note: string } {
  const way = direction(change);
  if (change.value === null) {
    if (!way) return currentAmount;
    const moved = currentAmount * (1 + way * stepShare);
    return Math.max(Math.round(moved / 10) * 10, 10);
  }
  if (!way) return change.value;
  if (change.currency && change.currency !== currency)
    return { note: "Dinos el nuevo máximo en la moneda de tu presupuesto." };
  return currentAmount + way * change.value;
}

function nextBudget(
  currentAmount: number,
  currency: Currency,
  priority: Priority,
  change: AnyChange,
  stepShare: number,
):
  | { amount: number; currency: Currency; priority: Priority }
  | { note: string } {
  if (change.action === "remove")
    return { note: "El presupuesto es necesario: dinos un monto máximo." };
  const target = budgetTarget(currentAmount, currency, change, stepShare);
  if (typeof target !== "number") return target;
  if (target <= 0) return { note: "Con esa rebaja no queda presupuesto." };
  const stated = change.value !== null && !direction(change);
  return {
    amount: target,
    currency: (stated && change.currency) || currency,
    priority: change.priority ?? priority,
  };
}

function changeBudget(
  needs: Needs,
  change: NeedChange,
  stepShare: number,
): Step<Needs> {
  const { maxMonthly, currency, priority } = needs.budget;
  const next = nextBudget(maxMonthly, currency, priority, change, stepShare);
  if ("note" in next) return { needs, note: next.note };
  return {
    needs: {
      ...needs,
      budget: {
        maxMonthly: next.amount,
        currency: next.currency,
        priority: next.priority,
      },
    },
  };
}

function changePurchaseBudget(
  needs: PurchaseNeeds,
  change: PurchaseNeedChange,
  stepShare: number,
): Step<PurchaseNeeds> {
  const { maxTotal, currency, priority } = needs.budget;
  const next = nextBudget(maxTotal, currency, priority, change, stepShare);
  if ("note" in next) return { needs, note: next.note };
  return {
    needs: {
      ...needs,
      budget: {
        maxTotal: next.amount,
        currency: next.currency,
        priority: next.priority,
      },
    },
  };
}

const minimums = {
  areaM2: {
    missing: "No pediste un área mínima. Dinos cuántos m².",
    lowest: "Con esa rebaja no queda área mínima.",
    move: (min: number, way: number, stepShare: number) =>
      Math.round(min * (1 + way * stepShare)),
  },
  bedrooms: {
    missing: "No pediste dormitorios. Dinos cuántos.",
    lowest: "No puedes pedir menos de un dormitorio.",
    move: (min: number, way: number) => min + way,
  },
};

function changeMinimum<T extends SharedNeeds>(
  needs: T,
  need: Minimum,
  change: AnyChange,
  stepShare: number,
): Step<T> {
  if (change.action === "remove")
    return { needs: { ...needs, [need]: undefined } };
  const stated = needs[need];
  const { missing, lowest, move } = minimums[need];
  const way = direction(change);
  const { value } = change;
  let min = value ?? stated?.min;
  if (way) {
    min =
      stated &&
      (value === null
        ? move(stated.min, way, stepShare)
        : stated.min + way * value);
  }
  if (min === undefined) return { needs, note: missing };
  if (min < 1) return { needs, note: lowest };
  const priority = change.priority ?? stated?.priority ?? "must";
  return { needs: { ...needs, [need]: { min, priority } } };
}

function changeFeature<T extends SharedNeeds>(
  needs: T,
  need: Feature,
  change: AnyChange,
): Step<T> {
  if (change.action === "remove")
    return { needs: { ...needs, [need]: undefined } };
  const priority = change.priority ?? needs[need]?.priority ?? "must";
  return { needs: { ...needs, [need]: { priority } } };
}

const districtSlugs: Record<
  NeedChange["action"],
  (current: string[], named: string[]) => string[]
> = {
  set: (current, named) => (named.length > 0 ? named : current),
  add: (current, named) => [...new Set([...current, ...named])],
  higher: (current, named) => [...new Set([...current, ...named])],
  remove: (current, named) => current.filter((slug) => !named.includes(slug)),
  lower: (current) => current,
};

function changeDistricts<T extends SharedNeeds>(
  needs: T,
  change: AnyChange,
  covered: District[],
): Step<T> {
  const findDistrict = districtFinder(covered);
  const named = change.districts.flatMap(
    (name) => findDistrict(name)?.slug ?? [],
  );
  const uncovered = change.districts.filter((name) => !findDistrict(name));
  const current = needs.districts;
  const slugs = districtSlugs[change.action](current?.slugs ?? [], named);
  if (slugs.length === 0 && !needs.near)
    return { needs, note: "Necesitas al menos un distrito." };
  const priority = change.priority ?? current?.priority ?? "must";
  return {
    needs: {
      ...needs,
      districts: slugs.length > 0 ? { slugs, priority } : undefined,
    },
    note:
      uncovered.length > 0
        ? `Aún no cubrimos ${uncovered.join(", ")}.`
        : undefined,
  };
}

function applySharedChange<T extends SharedNeeds>(
  needs: T,
  change: AnyChange,
  covered: District[],
  stepShare: number,
): Step<T> {
  switch (change.need) {
    case "districts":
      return changeDistricts(needs, change, covered);
    case "areaM2":
    case "bedrooms":
      return changeMinimum(needs, change.need, change, stepShare);
    case "budget":
      return { needs };
    default:
      return changeFeature(needs, change.need, change);
  }
}

function unusable({
  near,
  other,
}: Pick<AdjustRequest, "near" | "other">): string[] {
  const proximity = near.map(
    (place) =>
      `No podemos juzgar la cercanía («${place}»): de cada aviso solo sabemos el distrito.`,
  );
  const names = other.join(", ");
  return names ? [...proximity, `No podemos usar: ${names}.`] : proximity;
}

export function applyRequest(
  needs: Needs,
  request: AdjustRequest,
  covered: District[],
  stepShare: number,
): { needs: Needs; notes: string[] } {
  const kindNotes =
    request.homeKind === "room" && needs.bedrooms
      ? ["Quitamos el mínimo de dormitorios porque buscas una habitación."]
      : [];
  const start = request.homeKind ? withKind(needs, request.homeKind) : needs;
  const applied = request.changes.reduce<{ needs: Needs; notes: string[] }>(
    (done, change) => {
      const step =
        change.need === "budget"
          ? changeBudget(done.needs, change, stepShare)
          : applySharedChange(done.needs, change, covered, stepShare);
      const notes = step.note ? [...done.notes, step.note] : done.notes;
      return { needs: step.needs, notes };
    },
    { needs: start, notes: kindNotes },
  );
  return {
    needs: applied.needs,
    notes: [...applied.notes, ...unusable(request)],
  };
}

export function applyPurchaseRequest(
  needs: PurchaseNeeds,
  request: PurchaseAdjustRequest,
  covered: District[],
  stepShare: number,
): { needs: PurchaseNeeds; notes: string[] } {
  const applied = request.changes.reduce<{
    needs: PurchaseNeeds;
    notes: string[];
  }>(
    (done, change) => {
      const step =
        change.need === "budget"
          ? changePurchaseBudget(done.needs, change, stepShare)
          : applySharedChange(done.needs, change, covered, stepShare);
      const notes = step.note ? [...done.notes, step.note] : done.notes;
      return { needs: step.needs, notes };
    },
    { needs, notes: [] },
  );
  return {
    needs: applied.needs,
    notes: [...applied.notes, ...unusable(request)],
  };
}
