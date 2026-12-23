import { districtFinder } from "@/modules/districts/find-district";
import type { District } from "@/modules/districts/schema";
import type { ExchangeRate } from "@/modules/exchange-rate/schema";
import type { Needs } from "@/modules/needs/schema";
import { checkNeeds } from "./check-needs";
import { explainMatch } from "./explain-match";
import { monthlyCost, needsRate } from "./monthly-cost";
import {
  maxMatches,
  needKeySchema,
  type Check,
  type Match,
  type MonthlyCost,
  type ShortlistResult,
} from "./schema";

const costOrder: Record<MonthlyCost["status"], number> = {
  complete: 0,
  incomplete: 1,
  unknown: 2,
};

function count(
  { checks }: Match,
  priority: Check["priority"],
  outcome: Check["outcome"],
): number {
  return checks.filter(
    (check) => check.priority === priority && check.outcome === outcome,
  ).length;
}

function sortKeys(match: Match): number[] {
  const { cost } = match;
  return [
    count(match, "must", "unknown"),
    -count(match, "nice", "met"),
    count(match, "nice", "broken"),
    costOrder[cost.status],
    cost.status === "unknown" ? 0 : cost.amount,
  ];
}

function compareMatches(a: Match, b: Match): number {
  const other = sortKeys(b);
  return (
    sortKeys(a)
      .map((key, position) => key - (other[position] ?? 0))
      .find((difference) => difference !== 0) ?? 0
  );
}

function breaks(match: Match, need: Check["need"]): boolean {
  return match.checks.some(
    (check) =>
      check.need === need &&
      check.priority === "must" &&
      check.outcome === "broken",
  );
}

export function possibleMatches(options: Match[]): Match[] {
  return options
    .filter((option) => count(option, "must", "broken") === 0)
    .toSorted(compareMatches);
}

function rank(options: Match[]): ShortlistResult["result"] {
  const matches = possibleMatches(options).slice(0, maxMatches);
  if (matches.length > 0) return { status: "ranked", matches };

  const [blocker] = needKeySchema.options
    .map((need) => ({
      need,
      excluded: options.filter((option) => breaks(option, need)).length,
    }))
    .toSorted((a, b) => b.excluded - a.excluded);
  return blocker?.excluded
    ? { status: "nothing_fits", ...blocker, total: options.length }
    : { status: "no_listings" };
}

type Search = {
  needs: Needs;
  listings: Match["listing"][];
  districts: District[];
  rate: ExchangeRate | null;
};

export function assessListings({ needs, listings, districts, rate }: Search): {
  rate: ShortlistResult["rate"];
  homes: Match[];
} {
  const { currency } = needs.budget;
  const findDistrict = districtFinder(districts);
  const homes = listings.map((listing) => {
    const { facts } = listing;
    const cost = monthlyCost(facts, currency, rate);
    const checks = checkNeeds(needs, facts, cost, findDistrict);
    const explanation = explainMatch({ needs, facts, cost, checks });
    return { listing, cost, checks, explanation };
  });
  const converts = listings.some(({ facts }) => needsRate(facts, currency));
  return {
    rate: converts ? (rate ?? "unavailable") : "not_needed",
    homes,
  };
}

export function rankListings(search: Search): ShortlistResult {
  const { rate, homes } = assessListings(search);
  return { rate, result: rank(homes) };
}
