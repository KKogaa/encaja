import { districtFinder } from "@/modules/districts/find-district";
import type { District } from "@/modules/districts/schema";
import { withKind } from "@/modules/needs/home-kind";
import { isConfirmedNear } from "./nearness";
import {
  assessListings,
  ofAskedKind,
  possibleMatches,
  type Search,
} from "./rank-listings";
import type { Alternatives, Match } from "./schema";

function possibleHomes(
  search: Search,
  among: District[] | undefined,
  budget = search.needs.budget,
): Match[] {
  const needs = {
    ...search.needs,
    budget,
    districts: among && {
      slugs: among.map(({ slug }) => slug),
      priority: "must" as const,
    },
  };
  const listings = ofAskedKind(needs, search.listings).filter(
    ({ sharedBy }) => sharedBy,
  );
  const { homes } = assessListings({ ...search, needs, listings });
  const possible = possibleMatches(homes);
  return needs.near?.priority === "must"
    ? possible.filter(isConfirmedNear)
    : possible;
}

function possibleIn(
  search: Search,
  among: District[],
): Alternatives["districts"] {
  const findDistrict = districtFinder(among);
  const found = possibleHomes(search, among).map(
    ({ listing }) => findDistrict(listing.facts.district ?? "")?.slug,
  );
  return among
    .map(({ slug }) => ({
      slug,
      homes: found.filter((home) => home === slug).length,
    }))
    .filter(({ homes }) => homes > 0)
    .toSorted((a, b) => b.homes - a.homes);
}

function cheapestOverBudget(
  search: Search,
  chosen: District[] | undefined,
): number | undefined {
  const { budget } = search.needs;
  const homes = possibleHomes(search, chosen, { ...budget, priority: "nice" });
  const over = homes.flatMap(({ cost }) =>
    cost.status !== "unknown" && cost.amount > budget.maxMonthly
      ? [cost.amount]
      : [],
  );
  return over.length > 0 ? Math.min(...over) : undefined;
}

export function findAlternatives(search: Search): Alternatives {
  const { needs, districts } = search;
  const slugs = needs.districts?.slugs;
  const chosen = slugs && districts.filter(({ slug }) => slugs.includes(slug));
  const others = districts.filter(({ slug }) => !slugs?.includes(slug));
  const wholeHomes = { ...search, needs: withKind(needs, "whole_home") };
  const wholeHomeCount =
    needs.homeKind === "room" ? possibleHomes(wholeHomes, chosen).length : 0;
  const wholeHomesFrom =
    needs.homeKind === "room" && wholeHomeCount === 0
      ? cheapestOverBudget(wholeHomes, chosen)
      : undefined;
  return {
    wholeHomes: wholeHomeCount,
    ...(wholeHomesFrom !== undefined && { wholeHomesFrom }),
    districts:
      needs.districts?.priority === "must" ? possibleIn(search, others) : [],
    ...(search.outOfReach && { outOfReach: search.outOfReach }),
  };
}
