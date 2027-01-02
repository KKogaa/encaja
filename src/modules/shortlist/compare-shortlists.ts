import type { District } from "@/modules/districts/schema";
import type { ExchangeRate } from "@/modules/exchange-rate/schema";
import { formatMoney } from "@/modules/listings/fact-rows";
import { fitsKind } from "@/modules/listings/home-kind";
import {
  rentalHeading,
  withDistrictAndPrice,
} from "@/modules/listings/home-title";
import {
  askedKindLabels,
  byFeature,
  priorityLabels,
} from "@/modules/needs/labels";
import type { Needs, Priority } from "@/modules/needs/schema";
import { needLabels } from "./labels";
import { distanceFromAskedPlace, nearNeedText, ofPlace } from "./nearness";
import { rankListings } from "./rank-listings";
import {
  maxListed,
  maxMatches,
  needKeySchema,
  type Match,
  type NeedKey,
} from "./schema";

export type ChangedNeed = { label: string; before: string; after: string };
export type ShortlistComparison = {
  changed: ChangedNeed[];
  previous: Match[] | undefined;
  dropped: string[];
  sameOrder: boolean;
};

const notAsked = "sin pedir";
const kindLabel = "Tipo de alquiler";

function prioritized(text: string, priority: Priority): string {
  return `${text} (${priorityLabels[priority].toLowerCase()})`;
}

function values(
  needs: Needs,
  districts: District[],
): Record<NeedKey, string | undefined> {
  const { budget, near, bedrooms, areaM2 } = needs;
  const names = new Map(districts.map(({ slug, name }) => [slug, name]));
  return {
    budget: prioritized(
      formatMoney({ amount: budget.maxMonthly, currency: budget.currency }),
      budget.priority,
    ),
    districts:
      needs.districts &&
      prioritized(
        needs.districts.slugs
          .map((slug) => names.get(slug) ?? slug)
          .join(" o "),
        needs.districts.priority,
      ),
    near: near && prioritized(nearNeedText(near), near.priority),
    bedrooms:
      bedrooms && prioritized(`${bedrooms.min} o más`, bedrooms.priority),
    areaM2: areaM2 && prioritized(`${areaM2.min} m²`, areaM2.priority),
    ...byFeature((feature) => {
      const need = needs[feature];
      return need && prioritized("sí", need.priority);
    }),
  };
}

export function changedNeeds(
  before: Needs,
  after: Needs,
  districts: District[],
): ChangedNeed[] {
  const was = values(before, districts);
  const is = values(after, districts);
  const kind = {
    label: kindLabel,
    before: askedKindLabels[before.homeKind ?? "whole_home"],
    after: askedKindLabels[after.homeKind ?? "whole_home"],
  };
  const others = needKeySchema.options.map((need) => ({
    label: needLabels[need],
    before: was[need] ?? notAsked,
    after: is[need] ?? notAsked,
  }));
  return [kind, ...others].filter((need) => need.before !== need.after);
}

export function homeName({ listing, cost }: Match): string {
  const address = listing.sharedBy === undefined ? undefined : listing.address;
  const heading = rentalHeading(listing.facts, address);
  const district = listing.facts.district ?? "Distrito no indicado";
  if (cost.status === "unknown")
    return heading.from === "fallback"
      ? heading.title
      : `${heading.title} · ${district}`;
  const { amount, currency } = cost;
  return withDistrictAndPrice(
    heading,
    listing.facts.district,
    formatMoney({ amount: Math.round(amount), currency }),
  );
}

export function movement(
  before: Match[],
  match: Match,
  position: number,
): string | undefined {
  const was = before.findIndex(
    ({ listing }) => listing.id === match.listing.id,
  );
  if (was === -1) return "Nuevo en la lista";
  return was === position ? undefined : `Antes: ${was + 1}.º`;
}

function whyDropped(
  match: Match,
  setup: Omit<Parameters<typeof rankListings>[0], "listings"> & {
    isNewPlace: boolean;
  },
): string {
  const { near } = setup.needs;
  if (!fitsKind(setup.needs.homeKind, match.listing.facts.homeKind))
    return `${homeName(match)}: no cumple ${kindLabel}`;
  const { result } = rankListings({ ...setup, listings: [match.listing] });
  if (result.status === "nothing_fits")
    return `${homeName(match)}: no cumple ${needLabels[result.need]}`;
  if (
    near &&
    setup.isNewPlace &&
    !distanceFromAskedPlace(setup.needs, match.listing)
  )
    return `${homeName(match)}: salió de la lista al buscar cerca ${ofPlace(near)}`;
  return `${homeName(match)}: quedó fuera de las primeras ${maxListed}`;
}

function droppedLines(
  homes: Match[],
  setup: Parameters<typeof whyDropped>[1],
): string[] {
  const named = homes
    .slice(0, maxMatches)
    .map((home) => whyDropped(home, setup));
  const rest = homes.length - named.length;
  return rest > 0 ? [...named, `y ${rest} más`] : named;
}

export function compareShortlists({
  before,
  after,
  previousMatches,
  matches,
  districts,
  rate,
  hasShortlist,
}: {
  before: Needs;
  after: Needs;
  previousMatches: Match[];
  matches: Match[];
  districts: District[];
  rate: ExchangeRate | null;
  hasShortlist: boolean;
}): ShortlistComparison {
  const changed = changedNeeds(before, after, districts);
  const previous =
    hasShortlist && changed.length > 0 ? previousMatches : undefined;
  const left = (previous ?? []).filter(
    (home) => !matches.some(({ listing }) => listing.id === home.listing.id),
  );
  const dropped = droppedLines(left, {
    needs: after,
    districts,
    rate,
    isNewPlace: before.near?.place !== after.near?.place,
  });
  const sameOrder =
    previous !== undefined &&
    previous.length > 0 &&
    previous.length === matches.length &&
    previous.every(
      ({ listing }, position) => matches[position]?.listing.id === listing.id,
    );
  return { changed, previous, dropped, sameOrder };
}
