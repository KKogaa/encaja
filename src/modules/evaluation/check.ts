import type { Facts } from "@/modules/listings/schema";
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
  bedrooms: (facts) => facts.bedrooms,
  areaM2: (facts) => facts.areaM2,
  balcony: (facts) => facts.balcony,
  parking: (facts) => facts.parking,
  petsAllowed: (facts) => facts.petsAllowed,
  furnished: (facts) => facts.furnished,
};

export function unsupportedClaims(
  claims: Claim[],
  stated: Facts,
  needs: Needs,
): NeedKey[] {
  return claims
    .filter(({ need }) => {
      const fact = factOfNeed[need](stated);
      return !needs[need] || fact === null || fact === undefined;
    })
    .map(({ need }) => need);
}
