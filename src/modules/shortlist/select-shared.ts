import "server-only";
import { listDistricts } from "@/modules/districts/data";
import { latestExchangeRate } from "@/modules/exchange-rate/data";
import type { ExchangeRate } from "@/modules/exchange-rate/schema";
import type { Needs } from "@/modules/needs/schema";
import { getActiveSharedListings } from "@/modules/shared-listings/data";
import { findAlternatives } from "./alternatives";
import { withDistances } from "./home-distances";
import { extrasFor } from "./home-photos";
import { selectSharedHomes, type SharedSelection } from "./rank-listings";
import type { Alternatives } from "./schema";
import { sharedHome } from "./shared-home";

export type SharedSearchResult = SharedSelection & {
  extractoUnavailable: boolean;
  rate: ExchangeRate | null;
  alternatives?: Alternatives;
};

export async function selectShared(needs: Needs): Promise<SharedSearchResult> {
  const [shared, districts, rate] = await Promise.all([
    getActiveSharedListings({
      use: "free",
      rooms: needs.homeKind !== undefined,
    }),
    listDistricts(),
    latestExchangeRate(),
  ]);
  const chosen = new Set(needs.districts?.slugs);
  const covered = districts.filter(({ slug }) => chosen.has(slug));
  const search = await withDistances({
    // Each home is checked against this list, so its length can't be the caller's.
    needs: {
      ...needs,
      ...(needs.districts && {
        districts: {
          ...needs.districts,
          slugs: covered.map(({ slug }) => slug),
        },
      }),
    },
    listings: shared.listings.map(sharedHome),
    districts,
    rate,
  });
  const selection = selectSharedHomes(search);
  const alternatives = findAlternatives(search);
  const addExtras = await extrasFor(selection.homes);
  return {
    homes: selection.homes.map((home) => addExtras(home)),
    leftOut: selection.leftOut,
    extractoUnavailable: shared.extractoUnavailable,
    rate,
    alternatives,
  };
}
