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
    districts: { ...search.needs.districts, slugs, priority: "must" as const },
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

function cheapestOverBudget(
  search: Search,
  chosen: District[],
): number | undefined {
  const { needs } = search;
  const relaxed = {
    ...withKind(needs, "whole_home"),
    districts: {
      ...needs.districts,
      slugs: chosen.map(({ slug }) => slug),
      priority: "must" as const,
    },
    budget: { ...needs.budget, priority: "nice" as const },
  };
  const listings = ofAskedKind(relaxed, search.listings).filter(
    ({ sharedBy }) => sharedBy,
  );
  const { homes } = assessListings({ ...search, needs: relaxed, listings });
  const over = possibleMatches(homes).flatMap(({ cost }) =>
    cost.status !== "unknown" && cost.amount > needs.budget.maxMonthly
      ? [cost.amount]
      : [],
  );
  return over.length > 0 ? Math.min(...over) : undefined;
}

export function findAlternatives(search: Search): Alternatives {
  const { needs, districts } = search;
  const { slugs, priority } = needs.districts;
  const chosen = districts.filter(({ slug }) => slugs.includes(slug));
  const others = districts.filter(({ slug }) => !slugs.includes(slug));
  const wholeHomes =
    needs.homeKind === "room"
      ? possibleIn({ ...search, needs: withKind(needs, "whole_home") }, chosen)
      : [];
  const wholeHomeCount = wholeHomes.reduce(
    (total, { homes }) => total + homes,
    0,
  );
  const wholeHomesFrom =
    needs.homeKind === "room" && wholeHomeCount === 0
      ? cheapestOverBudget(search, chosen)
      : undefined;
  return {
    wholeHomes: wholeHomeCount,
    ...(wholeHomesFrom !== undefined && { wholeHomesFrom }),
    districts: priority === "must" ? possibleIn(search, others) : [],
  };
}
