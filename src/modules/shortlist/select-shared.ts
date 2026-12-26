import "server-only";
import { listDistricts } from "@/modules/districts/data";
import { latestExchangeRate } from "@/modules/exchange-rate/data";
import type { ExchangeRate } from "@/modules/exchange-rate/schema";
import type { Needs } from "@/modules/needs/schema";
import { getActiveSharedListings } from "@/modules/shared-listings/data";
import { selectSharedHomes, type SharedSelection } from "./rank-listings";
import { sharedHome } from "./shared-home";

export type SharedSearchResult = SharedSelection & {
  extractoUnavailable: boolean;
  rate: ExchangeRate | null;
};

export async function selectShared(needs: Needs): Promise<SharedSearchResult> {
  const [shared, districts, rate] = await Promise.all([
    getActiveSharedListings({ use: "free" }),
    listDistricts(),
    latestExchangeRate(),
  ]);
  const chosen = new Set(needs.districts.slugs);
  const covered = districts.filter(({ slug }) => chosen.has(slug));
  const selection = selectSharedHomes({
    // Each home is checked against this list, so its length can't be the caller's.
    needs: {
      ...needs,
      districts: {
        ...needs.districts,
        slugs: covered.map(({ slug }) => slug),
      },
    },
    listings: shared.listings.map(sharedHome),
    districts,
    rate,
  });
  return {
    ...selection,
    extractoUnavailable: shared.extractoUnavailable,
    rate,
  };
}
