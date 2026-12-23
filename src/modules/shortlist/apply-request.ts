import { districtFinder } from "@/modules/districts/find-district";
import type { District } from "@/modules/districts/schema";
import type { Feature } from "@/modules/needs/labels";
import type { Needs } from "@/modules/needs/schema";
import type { AdjustRequest, NeedChange } from "./adjust-request";

type Step = { needs: Needs; note?: string };
type Minimum = "areaM2" | "bedrooms";

/** How far "more" or "less" moves a need when the renter gives no number. */
const share = 0.1;

const directions = { lower: -1, higher: 1 };

function direction({ action, value }: NeedChange): number {
  if (value !== null || (action !== "lower" && action !== "higher")) return 0;
  return directions[action];
}

function changeBudget(needs: Needs, change: NeedChange): Step {
  if (change.action === "remove")
    return {
      needs,
      note: "El presupuesto es necesario: dinos un monto máximo.",
    };
  const { budget } = needs;
  const moved =
    Math.round((budget.maxMonthly * (1 + direction(change) * share)) / 10) * 10;
  return {
    needs: {
      ...needs,
      budget: {
        maxMonthly: change.value ?? Math.max(moved, 10),
        currency:
          change.value === null
            ? budget.currency
            : (change.currency ?? budget.currency),
        priority: change.priority ?? budget.priority,
      },
    },
  };
}

const minimums = {
  areaM2: {
    missing: "No pediste un área mínima. Dinos cuántos m².",
    lowest: "",
    move: (min: number, way: number) => Math.round(min * (1 + way * share)),
  },
  bedrooms: {
    missing: "No pediste dormitorios. Dinos cuántos.",
    lowest: "Ya pides un solo dormitorio.",
    move: (min: number, way: number) => min + way,
  },
};

function changeMinimum(needs: Needs, need: Minimum, change: NeedChange): Step {
  if (change.action === "remove")
    return { needs: { ...needs, [need]: undefined } };
  const stated = needs[need];
  const { missing, lowest, move } = minimums[need];
  const moved = stated && move(stated.min, direction(change));
  const min = change.value ?? moved;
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
): Step {
  switch (change.need) {
    case "budget":
      return changeBudget(needs, change);
    case "districts":
      return changeDistricts(needs, change, covered);
    case "areaM2":
    case "bedrooms":
      return changeMinimum(needs, change.need, change);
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
): { needs: Needs; notes: string[] } {
  const applied = request.changes.reduce<{ needs: Needs; notes: string[] }>(
    (done, change) => {
      const step = applyChange(done.needs, change, covered);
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
