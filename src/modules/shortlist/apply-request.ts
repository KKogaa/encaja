import { districtFinder } from "@/modules/districts/find-district";
import type { District } from "@/modules/districts/schema";
import { withKind } from "@/modules/needs/home-kind";
import type { Feature } from "@/modules/needs/labels";
import type { Needs } from "@/modules/needs/schema";
import type { AdjustRequest, NeedChange } from "./adjust-request";

type Step = { needs: Needs; note?: string };
type Minimum = "areaM2" | "bedrooms";

const directions = { lower: -1, higher: 1 };

function direction({ action }: NeedChange): number {
  return action === "lower" || action === "higher" ? directions[action] : 0;
}

function budgetTarget(
  budget: Needs["budget"],
  change: NeedChange,
  stepShare: number,
): number | { note: string } {
  const { maxMonthly, currency } = budget;
  const way = direction(change);
  if (change.value === null) {
    if (!way) return maxMonthly;
    const moved = maxMonthly * (1 + way * stepShare);
    return Math.max(Math.round(moved / 10) * 10, 10);
  }
  if (!way) return change.value;
  if (change.currency && change.currency !== currency)
    return { note: "Dinos el nuevo máximo en la moneda de tu presupuesto." };
  return maxMonthly + way * change.value;
}

function changeBudget(
  needs: Needs,
  change: NeedChange,
  stepShare: number,
): Step {
  if (change.action === "remove")
    return {
      needs,
      note: "El presupuesto es necesario: dinos un monto máximo.",
    };
  const { budget } = needs;
  const target = budgetTarget(budget, change, stepShare);
  if (typeof target !== "number") return { needs, ...target };
  if (target <= 0)
    return { needs, note: "Con esa rebaja no queda presupuesto." };
  const stated = change.value !== null && !direction(change);
  return {
    needs: {
      ...needs,
      budget: {
        maxMonthly: target,
        currency: (stated && change.currency) || budget.currency,
        priority: change.priority ?? budget.priority,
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

function changeMinimum(
  needs: Needs,
  need: Minimum,
  change: NeedChange,
  stepShare: number,
): Step {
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

function changeFeature(needs: Needs, need: Feature, change: NeedChange): Step {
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

function changeDistricts(
  needs: Needs,
  change: NeedChange,
  covered: District[],
): Step {
  const findDistrict = districtFinder(covered);
  const named = change.districts.flatMap(
    (name) => findDistrict(name)?.slug ?? [],
  );
  const uncovered = change.districts.filter((name) => !findDistrict(name));
  const slugs = districtSlugs[change.action](needs.districts.slugs, named);
  if (slugs.length === 0)
    return { needs, note: "Necesitas al menos un distrito." };
  const priority = change.priority ?? needs.districts.priority;
  return {
    needs: { ...needs, districts: { slugs, priority } },
    note:
      uncovered.length > 0
        ? `Aún no cubrimos ${uncovered.join(", ")}.`
        : undefined,
  };
}

function applyChange(
  needs: Needs,
  change: NeedChange,
  covered: District[],
  stepShare: number,
): Step {
  switch (change.need) {
    case "budget":
      return changeBudget(needs, change, stepShare);
    case "districts":
      return changeDistricts(needs, change, covered);
    case "areaM2":
    case "bedrooms":
      return changeMinimum(needs, change.need, change, stepShare);
    default:
      return changeFeature(needs, change.need, change);
  }
}

function unusable({ near, other }: AdjustRequest): string[] {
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
      const step = applyChange(done.needs, change, covered, stepShare);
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
