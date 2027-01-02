import { districtFinder } from "@/modules/districts/find-district";
import type { District } from "@/modules/districts/schema";
import type { ExchangeRate } from "@/modules/exchange-rate/schema";
import { fitsKind, isRoom } from "@/modules/listings/home-kind";
import type { Needs } from "@/modules/needs/schema";
import { checkNeeds } from "./check-needs";
import { explainMatch } from "./explain-match";
import { matchConfig } from "./match-config";
import { monthlyCost, needsRate, toCents } from "./monthly-cost";
import {
  maxListed,
  maxMatches,
  needKeySchema,
  type Check,
  type Match,
  type MonthlyCost,
  type NeedKey,
  type SharedHome,
  type ShortlistResult,
} from "./schema";

const costOrder: Record<MonthlyCost["status"], number> = {
  complete: 0,
  incomplete: 1,
  unknown: 2,
};

function count(
  checks: Check[],
  priority: Check["priority"],
  outcome: Check["outcome"],
): number {
  return checks.filter(
    (check) => check.priority === priority && check.outcome === outcome,
  ).length;
}

export type RankFacts = {
  mustUnknown: number;
  niceMet: number;
  niceBroken: number;
};

export function checksForOrder({ checks, assumedCost }: Match): Check[] {
  if (assumedCost === undefined) return checks;
  return checks.map((check) =>
    check.need === "budget" ? { ...check, outcome: "met" } : check,
  );
}

export function rankFacts(match: Match): RankFacts {
  const checks = checksForOrder(match);
  return {
    mustUnknown: count(checks, "must", "unknown"),
    niceMet: count(checks, "nice", "met") + (match.wishesCountedAsMet ?? 0),
    niceBroken: count(checks, "nice", "broken"),
  };
}

function costKeys({ cost, assumedCost }: Match): [number, number] {
  if (assumedCost !== undefined) return [costOrder.complete, assumedCost];
  return [costOrder[cost.status], cost.status === "unknown" ? 0 : cost.amount];
}

function sortKeys(match: Match): number[] {
  const { mustUnknown, niceMet, niceBroken } = rankFacts(match);
  return [mustUnknown, -niceMet, niceBroken, ...costKeys(match)];
}

function compareMatches(a: Match, b: Match): number {
  const other = sortKeys(b);
  return (
    sortKeys(a)
      .map((key, position) => key - (other[position] ?? 0))
      .find((difference) => difference !== 0) ?? 0
  );
}

function isUnplaced({ listing }: Match, { need, outcome }: Check): boolean {
  return (
    need === "districts" &&
    outcome === "unknown" &&
    listing.sharedBy !== undefined
  );
}

function breaks(match: Match, need: Check["need"]): boolean {
  return match.checks.some(
    (check) =>
      check.need === need &&
      check.priority === "must" &&
      (check.outcome === "broken" || isUnplaced(match, check)),
  );
}

export function possibleMatches(options: Match[]): Match[] {
  return options
    .filter(
      (option) => !needKeySchema.options.some((need) => breaks(option, need)),
    )
    .toSorted(compareMatches);
}

/** Counts for homes a result must reckon with but doesn't receive. */
export type LeftOut = {
  total: number;
  excluded: Partial<Record<NeedKey, number>>;
  converts: boolean;
};

export type SharedSelection = { homes: SharedHome[]; leftOut: LeftOut };

export const nothingLeftOut: LeftOut = {
  total: 0,
  excluded: {},
  converts: false,
};

function excludedBy(options: Match[], need: NeedKey): number {
  return options.filter((option) => breaks(option, need)).length;
}

function rank(
  options: Match[],
  leftOut: LeftOut,
  limit: number,
): ShortlistResult["result"] {
  const matches = possibleMatches(options).slice(0, limit);
  if (matches.length > 0) return { status: "ranked", matches };

  const [blocker] = needKeySchema.options
    .map((need) => ({
      need,
      excluded: excludedBy(options, need) + (leftOut.excluded[need] ?? 0),
    }))
    .toSorted((a, b) => b.excluded - a.excluded);
  return blocker?.excluded
    ? {
        status: "nothing_fits",
        ...blocker,
        total: options.length + leftOut.total,
      }
    : { status: "no_listings" };
}

type Search = {
  needs: Needs;
  listings: Match["listing"][];
  districts: District[];
  rate: ExchangeRate | null;
};

function assumedCost(
  cost: MonthlyCost,
  { homeKind, maintenance }: Match["listing"]["facts"],
  maxMonthly: number,
): Pick<Match, "assumedCost"> {
  if (cost.status !== "incomplete" || maintenance !== null) return {};
  const share = isRoom(homeKind) ? 0 : matchConfig.maintenanceAllowanceShare;
  const allowance = toCents(maxMonthly * share);
  const total = toCents(cost.amount + allowance);
  return total <= maxMonthly ? { assumedCost: total } : {};
}

function wishesCountedAsMet(
  { bedrooms }: Needs,
  { homeKind }: Match["listing"]["facts"],
): Pick<Match, "wishesCountedAsMet"> {
  return isRoom(homeKind) && bedrooms?.priority === "nice"
    ? { wishesCountedAsMet: 1 }
    : {};
}

export function ofAskedKind<Home extends Match["listing"]>(
  { homeKind }: Needs,
  listings: Home[],
): Home[] {
  return listings.filter(({ facts }) => fitsKind(homeKind, facts.homeKind));
}

export function assessListings({ needs, listings, districts, rate }: Search): {
  rate: ShortlistResult["rate"];
  homes: Match[];
} {
  const { currency, maxMonthly } = needs.budget;
  const findDistrict = districtFinder(districts);
  const homes = listings.map((listing) => {
    const { facts } = listing;
    const cost = monthlyCost(facts, currency, rate);
    const checks = checkNeeds(needs, facts, cost, findDistrict);
    const explanation = explainMatch({ needs, facts, cost, checks });
    return {
      listing,
      cost,
      checks,
      explanation,
      ...assumedCost(cost, facts, maxMonthly),
      ...wishesCountedAsMet(needs, facts),
    };
  });
  const converts = listings.some(({ facts }) => needsRate(facts, currency));
  return {
    rate: converts ? (rate ?? "unavailable") : "not_needed",
    homes,
  };
}

export function rankListings(
  search: Search,
  leftOut: LeftOut = nothingLeftOut,
  limit = maxMatches,
): ShortlistResult {
  const listings = ofAskedKind(search.needs, search.listings);
  const { rate, homes } = assessListings({ ...search, listings });
  const converts = leftOut.converts && rate === "not_needed";
  return {
    rate: converts ? (search.rate ?? "unavailable") : rate,
    result: rank(homes, leftOut, limit),
  };
}

/**
 * The shared homes that can reach a result, whatever it is ranked with: a home
 * outside the best of its own group is outside the best of any larger one.
 */
export function selectSharedHomes({
  listings,
  ...search
}: Omit<Search, "listings"> & { listings: SharedHome[] }): SharedSelection {
  const { rate, homes } = assessListings({
    ...search,
    listings: ofAskedKind(search.needs, listings),
  });
  const best = new Set(
    possibleMatches(homes)
      .slice(0, maxListed)
      .map(({ listing }) => listing.id),
  );
  const others = homes.filter(({ listing }) => !best.has(listing.id));
  return {
    homes: listings.filter(({ id }) => best.has(id)),
    leftOut: {
      total: others.length,
      excluded: Object.fromEntries(
        needKeySchema.options.map((need) => [need, excludedBy(others, need)]),
      ),
      converts: rate !== "not_needed",
    },
  };
}
