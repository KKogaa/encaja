import { isRoom } from "./home-kind";
import { factKeySchema, factsSchema, type Facts, type Listing } from "./schema";

const percentTolerance = 5;

function isClose(first: number, second: number): boolean {
  return (
    Math.abs(first - second) * 100 <= Math.min(first, second) * percentTolerance
  );
}

function isLikelyDuplicate(first: Facts, second: Facts): boolean {
  const { rent, areaM2, bedrooms, district } = first;
  if (isRoom(first.homeKind) || isRoom(second.homeKind)) return false;
  if (!district || bedrooms === null || areaM2 === null) return false;
  if (!rent?.currency || second.areaM2 === null) return false;
  if (rent.currency !== second.rent?.currency) return false;
  return (
    district === second.district &&
    bedrooms === second.bedrooms &&
    isClose(areaM2, second.areaM2) &&
    isClose(rent.amount, second.rent.amount)
  );
}

export function duplicatePosition(
  listings: Listing[],
  added: Listing,
): number | undefined {
  const position = listings.findIndex(({ facts }) =>
    isLikelyDuplicate(facts, added.facts),
  );
  return position < 0 ? undefined : position;
}

export function mergeListings(saved: Listing, added: Listing): Listing {
  const merged = factKeySchema.options.map((key) => {
    const bySaved = saved.providedByRenter.includes(key);
    const byAdded = added.providedByRenter.includes(key);
    const preferred = bySaved === byAdded ? saved.facts[key] === null : byAdded;
    const from = preferred && added.facts[key] !== null ? added : saved;
    const provided = from.providedByRenter.includes(key);
    return { key, value: from.facts[key], provided };
  });
  return {
    facts: factsSchema.parse(
      Object.fromEntries(merged.map(({ key, value }) => [key, value])),
    ),
    providedByRenter: merged
      .filter(({ provided }) => provided)
      .map(({ key }) => key),
    source: { ...saved.source, url: saved.source.url ?? added.source.url },
  };
}
