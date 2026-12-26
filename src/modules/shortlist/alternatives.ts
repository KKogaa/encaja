import { districtFinder } from "@/modules/districts/find-district";
import type { District } from "@/modules/districts/schema";
import { withKind } from "@/modules/needs/home-kind";
import { assessListings, ofAskedKind, possibleMatches } from "./rank-listings";
import type { Alternatives } from "./schema";

type Search = Parameters<typeof assessListings>[0];

function possibleIn(
  search: Search,
  among: District[],
): Alternatives["districts"] {
  const slugs = among.map(({ slug }) => slug);
  const needs = {
    ...search.needs,
    districts: { ...search.needs.districts, slugs },
  };
  const listings = ofAskedKind(needs, search.listings).filter(
    ({ sharedBy }) => sharedBy,
  );
  const { homes } = assessListings({ ...search, needs, listings });
  const findDistrict = districtFinder(among);
  const found = possibleMatches(homes).map(
    ({ listing }) => findDistrict(listing.facts.district ?? "")?.slug,
  );
  return slugs
    .map((slug) => ({
      slug,
      homes: found.filter((home) => home === slug).length,
    }))
    .filter(({ homes }) => homes > 0)
    .toSorted((a, b) => b.homes - a.homes);
}

export function roomAlternatives(search: Search): Alternatives | undefined {
  const { needs, districts } = search;
  if (!needs.homeKind) return undefined;
  const { slugs, priority } = needs.districts;
  const chosen = districts.filter(({ slug }) => slugs.includes(slug));
  const others = districts.filter(({ slug }) => !slugs.includes(slug));
  const wholeHomes =
    needs.homeKind === "room"
      ? possibleIn({ ...search, needs: withKind(needs, "whole_home") }, chosen)
      : [];
  return {
    wholeHomes: wholeHomes.reduce((total, { homes }) => total + homes, 0),
    districts: priority === "must" ? possibleIn(search, others) : [],
  };
}
