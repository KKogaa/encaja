import type { Needs } from "@/modules/needs/schema";
import type { SavedListing } from "@/modules/listings/schema";
import { assessListings } from "@/modules/shortlist/rank-listings";

export type ComparedHomes = ReturnType<typeof assessListings> & {
  needs: Needs;
};

export function compareHomes(
  search: Omit<Parameters<typeof assessListings>[0], "listings"> & {
    listings: SavedListing[];
  },
  ids: string[],
): ComparedHomes {
  const listings = search.listings
    .toReversed()
    .filter(({ id }) => ids.includes(id));
  return { needs: search.needs, ...assessListings({ ...search, listings }) };
}

export function comparisonRequest(ids: string[]): string {
  return ids.toSorted().join(",");
}
