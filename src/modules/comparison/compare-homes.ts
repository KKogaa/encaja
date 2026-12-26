import type { Needs } from "@/modules/needs/schema";
import {
  assessListings,
  rankListings,
} from "@/modules/shortlist/rank-listings";
import type { RankedListing, SharedHome } from "@/modules/shortlist/schema";

export type ComparedHomes = ReturnType<typeof assessListings> & {
  needs: Needs;
};

type Search = Omit<Parameters<typeof assessListings>[0], "listings"> & {
  listings: RankedListing[];
};

export function compareHomes(search: Search, ids: string[]): ComparedHomes {
  const byId = new Map(search.listings.map((listing) => [listing.id, listing]));
  const listings = ids.flatMap((id) => byId.get(id) ?? []);
  return { needs: search.needs, ...assessListings({ ...search, listings }) };
}

export function sharedInOptions(search: Search): SharedHome[] {
  const { result } = rankListings(search);
  if (result.status !== "ranked") return [];
  return result.matches.flatMap(({ listing }) =>
    listing.sharedBy === undefined ? [] : [listing],
  );
}

export function comparisonRequest(ids: string[]): string {
  return ids.map(encodeURIComponent).toSorted().join(",");
}

export function idsIn(request: string): string[] {
  return request ? request.split(",").map(decodeURIComponent) : [];
}
