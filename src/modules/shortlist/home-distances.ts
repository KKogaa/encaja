import "server-only";
import { districtFinder } from "@/modules/districts/find-district";
import type { District } from "@/modules/districts/schema";
import type { Near, SearchNeeds } from "@/modules/needs/schema";
import { buildConfig } from "@/modules/places/build-config";
import { distanceTo } from "@/modules/places/distance";
import type { Place } from "@/modules/places/schema";
import type { HomeDistance, RankedListing } from "./schema";

type Located<Listing extends RankedListing> = {
  needs: Pick<SearchNeeds, "districts" | "near">;
  listings: Listing[];
  districts: District[];
};

async function findPlace({ place }: Near): Promise<Place | undefined> {
  const { placeById } = await import("@/modules/places/data");
  return placeById(place);
}

function leastMeters({ reach }: Place, slug: string): number {
  return reach[slug] ?? buildConfig.reachMeters + 1;
}

function areChosenDistrictsOutOfReach(
  { districts, near }: Pick<SearchNeeds, "districts" | "near">,
  place: Place,
): boolean {
  if (districts?.priority !== "must" || near?.priority !== "must") return false;
  const { slugs } = districts;
  return (
    slugs.length > 0 &&
    slugs.every((slug) => leastMeters(place, slug) > near.maxMeters)
  );
}

function distanceMeter(near: Near, place: Place, districts: District[]) {
  const findDistrict = districtFinder(districts);
  return (listing: RankedListing): HomeDistance | undefined => {
    if (listing.sharedBy === undefined) return undefined;
    const { coordinates, facts } = listing;
    if (coordinates) {
      const { latitude, longitude } = coordinates;
      const meters = Math.ceil(distanceTo(place.shape, [latitude, longitude]));
      const isInside = place.shape.type === "areas" && meters === 0;
      return {
        place: near.place,
        meters,
        kind: isInside ? "inside" : "measured",
      };
    }
    const district = findDistrict(facts.district ?? "");
    if (!district) return undefined;
    return {
      place: near.place,
      meters: leastMeters(place, district.slug),
      kind: "at_least",
    };
  };
}

export async function withDistances<
  Listing extends RankedListing,
  Search extends Located<Listing>,
>(
  search: Search & Located<Listing>,
): Promise<Search & { listings: Listing[]; outOfReach?: true }> {
  const { needs, listings, districts } = search;
  const place = needs.near && (await findPlace(needs.near));
  if (!needs.near || !place) return search;
  const distanceOf = distanceMeter(needs.near, place, districts);
  return {
    ...search,
    listings: listings.map((listing) => {
      const distance = distanceOf(listing);
      return distance ? { ...listing, distance } : listing;
    }),
    ...(areChosenDistrictsOutOfReach(needs, place) && { outOfReach: true }),
  };
}
