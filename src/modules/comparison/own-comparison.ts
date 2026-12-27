import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import {
  deliverResult,
  getCredits,
  type Delivery,
} from "@/modules/credits/data";
import type { Credits } from "@/modules/credits/schema";
import { listDistricts } from "@/modules/districts/data";
import { latestExchangeRate } from "@/modules/exchange-rate/data";
import { getOwnListings } from "@/modules/listings/data";
import { getOwnNeeds } from "@/modules/needs/data";
import { isPurchase } from "@/modules/needs/schema";
import type { StoredNeeds } from "@/modules/needs/storage";
import { photosFor } from "@/modules/shortlist/home-photos";
import { homesFor, requestFor } from "@/modules/shortlist/own-shortlist";
import type { RankedListing } from "@/modules/shortlist/schema";
import { isExtractoHome, isSharedHome } from "@/modules/shortlist/shared-home";
import {
  compareHomes,
  comparisonRequest,
  idsIn,
  sharedInOptions,
  type ComparedHomes,
} from "./compare-homes";
import { compareLimits } from "./compare-rows";

export type Opening =
  | Delivery<ComparedHomes>
  | { status: "homes_gone"; ids: string[] }
  | { status: "homes_unavailable" };

export type OwnComparison = {
  needs: StoredNeeds;
  homes: RankedListing[];
  credits: Credits;
  extractoUnavailable: boolean;
};

const requestSchema = z.strictObject({
  ids: z
    .array(z.string().min(1).max(200))
    .min(compareLimits.min)
    .max(compareLimits.max)
    .refine((ids) => new Set(ids).size === ids.length),
  pay: z.boolean(),
});

async function readHomes(
  ownerId: string,
  ids: string[],
): Promise<{ homes: RankedListing[]; extractoUnavailable: boolean }> {
  if (!ids.some(isSharedHome))
    return { homes: await getOwnListings(ownerId), extractoUnavailable: false };
  return homesFor(ownerId, "paid", true);
}

function missingStatus(
  ids: string[],
  known: Set<string | undefined>,
  extractoUnavailable: boolean,
): Exclude<Opening, Delivery<ComparedHomes>> | undefined {
  const missing = ids.filter((id) => !known.has(id));
  if (missing.length === 0) return undefined;
  if (missing.some((id) => !isSharedHome(id))) notFound();
  const gone = missing.filter(
    (id) => !(extractoUnavailable && isExtractoHome(id)),
  );
  if (gone.length > 0) return { status: "homes_gone", ids: gone };
  return { status: "homes_unavailable" };
}

async function compareWithPhotos(
  compared: ComparedHomes,
): Promise<ComparedHomes> {
  const addPhotos = await photosFor(
    compared.homes.map(({ listing }) => listing),
  );
  return {
    ...compared,
    homes: compared.homes.map((match) => ({
      ...match,
      listing: addPhotos(match.listing),
    })),
  };
}

function pickerHomes(
  homes: RankedListing[],
  paidOptions: boolean,
  comparedIds: string[],
  search: Omit<Parameters<typeof sharedInOptions>[0], "listings">,
): RankedListing[] {
  const own = homes.filter((home) => home.sharedBy === undefined);
  const shared = new Map(
    homes.flatMap((home) =>
      home.sharedBy === undefined ? [] : [[home.id, home] as const],
    ),
  );
  const options = paidOptions
    ? sharedInOptions({ ...search, listings: homes })
    : [];
  const chosen = new Map(options.map((home) => [home.id, home]));
  const previouslyCompared = comparedIds.flatMap((id) => {
    const home = shared.get(id);
    return home && !chosen.has(id) ? [[id, home] as const] : [];
  });
  return [
    ...own.toReversed(),
    ...new Map([...chosen, ...previouslyCompared]).values(),
  ];
}

export async function getOwnComparison(
  ownerId: string,
): Promise<OwnComparison> {
  const [needs, credits, shortlistCredits] = await Promise.all([
    getOwnNeeds(ownerId),
    getCredits(ownerId, "comparison"),
    getCredits(ownerId, "shortlist"),
  ]);
  if (needs.status !== "saved" || isPurchase(needs.needs))
    return { needs, homes: [], credits, extractoUnavailable: false };
  const [{ homes, extractoUnavailable }, districts, rate] = await Promise.all([
    homesFor(ownerId, "paid", true),
    listDistricts(),
    latestExchangeRate(),
  ]);
  const paidOptions = shortlistCredits.paid.includes(requestFor(needs.needs));
  const comparedIds = credits.paid.flatMap(idsIn);
  return {
    needs,
    homes: pickerHomes(homes, paidOptions, comparedIds, {
      needs: needs.needs,
      districts,
      rate,
    }),
    credits,
    extractoUnavailable,
  };
}

export async function openOwnComparison(
  ownerId: string,
  input: unknown,
): Promise<Opening> {
  const { ids, pay } = requestSchema.parse(input);
  const [stored, { homes, extractoUnavailable }, districts, rate] =
    await Promise.all([
      getOwnNeeds(ownerId),
      readHomes(ownerId, ids),
      listDistricts(),
      latestExchangeRate(),
    ]);
  const refused = missingStatus(
    ids,
    new Set(homes.map(({ id }) => id)),
    extractoUnavailable,
  );
  if (refused) return refused;
  if (stored.status !== "saved" || isPurchase(stored.needs))
    return { status: "no_match" };
  const compared = compareHomes(
    { needs: stored.needs, listings: homes, districts, rate },
    ids,
  );
  return deliverResult(
    ownerId,
    { kind: "comparison", request: comparisonRequest(ids), pay },
    () => compareWithPhotos(compared),
  );
}
