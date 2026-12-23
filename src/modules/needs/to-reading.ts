import type { District } from "@/modules/districts/schema";
import { features } from "./labels";
import type { Answer, ReadNeeds } from "./reading";

function comparable(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();
}

/** Turns the model's answer into form entries, keeping only what was stated. */
export function toReading(answer: Answer, covered: District[]): ReadNeeds {
  const slugs = new Map(
    covered.map(({ slug, name }) => [comparable(name), slug]),
  );
  const names = answer.districts?.names ?? [];
  const found = names.flatMap((name) => slugs.get(comparable(name)) ?? []);
  const { budget, bedrooms, areaM2 } = answer;
  const stated = features.flatMap((feature) =>
    answer[feature] ? [[feature, answer[feature]]] : [],
  );
  return {
    status: "read",
    draft: {
      ...(budget && { budget }),
      ...(found.length > 0 && {
        districts: { slugs: found, priority: answer.districts!.priority },
      }),
      ...(bedrooms && { bedrooms }),
      ...(areaM2 && { areaM2 }),
      ...Object.fromEntries(stated),
    },
    uncovered: names.filter((name) => !slugs.has(comparable(name))),
    ignored: answer.otherRequirements,
  };
}
