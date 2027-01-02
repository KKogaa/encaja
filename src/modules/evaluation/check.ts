import type { Facts } from "@/modules/listings/schema";
import { byFeature } from "@/modules/needs/labels";
import type { Needs } from "@/modules/needs/schema";
import type { Claim, NeedKey } from "@/modules/shortlist/schema";

function normalised(value: unknown): string {
  return JSON.stringify(value, (_, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).toSorted())
      : Array.isArray(item)
        ? item.toSorted()
        : item,
  );
}

export function inventedFields(
  read: Record<string, unknown>,
  stated: Record<string, unknown>,
): string[] {
  return Object.entries(read)
    .filter(([, value]) => value !== null && value !== undefined)
    .filter(([key, value]) => normalised(value) !== normalised(stated[key]))
    .map(([key]) => key);
}

const factOfNeed: Record<NeedKey, (facts: Facts) => unknown> = {
  budget: (facts) => facts.rent?.currency,
  districts: (facts) => facts.district,
  near: () => null,
  bedrooms: (facts) => facts.bedrooms,
  areaM2: (facts) => facts.areaM2,
  ...byFeature((feature) => (facts: Facts) => facts[feature]),
};

export function unsupportedClaims(
  claims: Claim[],
  stated: Facts,
  needs: Needs,
): NeedKey[] {
  return claims
    .flatMap(({ need, alsoAbout = [] }) => [need, ...alsoAbout])
    .filter((need) => {
      const fact = factOfNeed[need](stated);
      return !needs[need] || fact === null || fact === undefined;
    });
}
