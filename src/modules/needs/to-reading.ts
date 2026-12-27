import { districtFinder } from "@/modules/districts/find-district";
import type { District } from "@/modules/districts/schema";
import { features } from "./labels";
import type { Needs } from "./schema";
import type { Answer, ReadNeeds } from "./reading";

/** Turns the model's answer into form entries, keeping only what was stated. */
export function toReading(
  answer: Omit<Answer, "question">,
  covered: District[],
): ReadNeeds {
  const findDistrict = districtFinder(covered);
  const names = answer.districts?.names ?? [];
  const found = names.flatMap((name) => findDistrict(name)?.slug ?? []);
  const { operation, homeKind, bedrooms, areaM2 } = answer;
  const { period, ...budget } = answer.budget ?? {};
  const kind =
    homeKind === "room" || homeKind === "either" ? homeKind : undefined;
  const stated = features.flatMap((feature) =>
    answer[feature] ? [[feature, answer[feature]]] : [],
  );
  return {
    status: "read",
    draft: {
      ...(kind && { homeKind: kind }),
      ...(answer.budget && { budget: budget as Needs["budget"] }),
      ...(found.length > 0 && {
        districts: { slugs: found, priority: answer.districts!.priority },
      }),
      ...(bedrooms && kind !== "room" && { bedrooms }),
      ...(areaM2 && { areaM2 }),
      ...Object.fromEntries(stated),
    },
    ...(operation && { operation }),
    ...(period && { period }),
    uncovered: names.filter((name) => !findDistrict(name)),
    ignored: answer.otherRequirements,
  };
}
