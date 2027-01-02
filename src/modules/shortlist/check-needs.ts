import type { District } from "@/modules/districts/schema";
import { isRoom } from "@/modules/listings/home-kind";
import type { Facts } from "@/modules/listings/schema";
import { byFeature } from "@/modules/needs/labels";
import type { Needs } from "@/modules/needs/schema";
import { nearOutcome } from "./nearness";
import {
  needKeySchema,
  type Check,
  type HomeDistance,
  type MonthlyCost,
  type NeedKey,
} from "./schema";

type Outcome = Check["outcome"];
export type FindDistrict = (name: string) => District | undefined;

function outcomeOf(met: boolean): Outcome {
  return met ? "met" : "broken";
}

function withinBudget(cost: MonthlyCost, max: number): Outcome {
  if (cost.status === "unknown") return "unknown";
  if (cost.amount > max) return "broken";
  return cost.status === "complete" ? "met" : "unknown";
}

function inDistricts(
  name: string | null,
  slugs: string[],
  findDistrict: FindDistrict,
): Outcome {
  if (name === null) return "unknown";
  const district = findDistrict(name);
  return outcomeOf(district !== undefined && slugs.includes(district.slug));
}

function atLeast(value: number | null, min?: number): Outcome {
  if (value === null || min === undefined) return "unknown";
  return outcomeOf(value >= min);
}

function ifStated(value: boolean | null): Outcome {
  return value === null ? "unknown" : outcomeOf(value);
}

function isAbout(need: NeedKey, needs: Needs, facts: Facts): boolean {
  if (need === "bedrooms") return !isRoom(facts.homeKind);
  return need !== "areaM2" || needs.homeKind !== "either";
}

export function checkNeeds(
  needs: Needs,
  facts: Facts,
  cost: MonthlyCost,
  findDistrict: FindDistrict,
  distance?: HomeDistance,
): Check[] {
  const outcomes: Record<Check["need"], Outcome> = {
    budget: withinBudget(cost, needs.budget.maxMonthly),
    districts: inDistricts(
      facts.district,
      needs.districts?.slugs ?? [],
      findDistrict,
    ),
    near: nearOutcome(needs.near, distance),
    bedrooms: atLeast(facts.bedrooms, needs.bedrooms?.min),
    areaM2: atLeast(facts.areaM2, needs.areaM2?.min),
    ...byFeature((feature) => ifStated(facts[feature])),
  };
  return needKeySchema.options.flatMap((need) => {
    const stated = needs[need];
    return stated && isAbout(need, needs, facts)
      ? [{ need, priority: stated.priority, outcome: outcomes[need] }]
      : [];
  });
}
