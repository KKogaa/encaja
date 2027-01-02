import type { Needs, PurchaseNeeds } from "@/modules/needs/schema";
import type {
  SaleMatch,
  SaleShortlistResult,
} from "@/modules/shortlist/sale-schema";
import {
  assessListings,
  rankListings,
} from "@/modules/shortlist/rank-listings";
import type { RankedListing, SharedHome } from "@/modules/shortlist/schema";

export type ComparedRentals = ReturnType<typeof assessListings> & {
  operation: "rent";
  needs: Needs;
};

export type ComparedSales = {
  operation: "buy";
  needs: PurchaseNeeds;
  rate: SaleShortlistResult["rate"];
  homes: SaleMatch[];
};

export type ComparedHomes = ComparedRentals | ComparedSales;

type Search = Omit<Parameters<typeof assessListings>[0], "listings"> & {
  listings: RankedListing[];
};

export function compareHomes(search: Search, ids: string[]): ComparedRentals {
  const byId = new Map(search.listings.map((listing) => [listing.id, listing]));
  const listings = ids.flatMap((id) => byId.get(id) ?? []);
  return {
    operation: "rent",
    needs: search.needs,
    ...assessListings({ ...search, listings }),
  };
}

export function compareSales(
  { needs, rate, homes }: Omit<ComparedSales, "operation">,
  ids: string[],
): ComparedSales {
  const byId = new Map(homes.map((home) => [home.listing.id, home]));
  return {
    operation: "buy",
    needs,
    rate,
    homes: ids.flatMap((id) => byId.get(id) ?? []),
  };
}

export function rentalNeeds({
  districts,
  near,
  bedrooms,
  areaM2,
  balcony,
  parking,
  petsAllowed,
  furnished,
  budget,
}: PurchaseNeeds): Needs {
  return {
    districts,
    ...(near && { near }),
    bedrooms,
    areaM2,
    balcony,
    parking,
    petsAllowed,
    furnished,
    budget: {
      maxMonthly: Number.MAX_SAFE_INTEGER,
      currency: budget.currency,
      priority: "nice",
    },
  };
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
