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
import { getOwnListings, getOwnSaleListings } from "@/modules/listings/data";
import type { SavedSaleListing } from "@/modules/listings/sale-listing";
import { getOwnNeeds } from "@/modules/needs/data";
import { isPurchase, type PurchaseNeeds } from "@/modules/needs/schema";
import type { StoredNeeds } from "@/modules/needs/storage";
import {
  currentIds,
  isExtractoId,
} from "@/modules/shared-listings/current-ids";
import { extractoProjectsSourceId } from "@/modules/shared-listings/schema";
import { listOwnerHomeIds } from "@/modules/saved-homes/data";
import { advertsFor } from "@/modules/shortlist/home-adverts";
import { withDistances } from "@/modules/shortlist/home-distances";
import { extrasFor } from "@/modules/shortlist/home-photos";
import { isSaleHomeId, saleSearch } from "@/modules/shortlist/own-sales";
import { homesFor, requestFor } from "@/modules/shortlist/own-shortlist";
import { assessSales, rankSales } from "@/modules/shortlist/rank-sales";
import type {
  SaleMatch,
  SaleShortlistResult,
} from "@/modules/shortlist/sale-schema";
import type { RankedListing } from "@/modules/shortlist/schema";
import { isExtractoHome, isSharedHome } from "@/modules/shortlist/shared-home";
import {
  compareHomes,
  comparisonRequest,
  compareSales,
  idsIn,
  rentalNeeds,
  sharedInOptions,
  type ComparedHomes,
  type ComparedRentals,
  type ComparedSales,
} from "./compare-homes";
import { compareLimits } from "./compare-rows";

export type Opening =
  | Delivery<ComparedHomes>
  | { status: "homes_gone"; ids: string[] }
  | { status: "homes_unavailable" }
  | { status: "same_home" }
  | { status: "mixed" };

export type OwnSales = {
  rate: SaleShortlistResult["rate"];
  homes: SaleMatch[];
};

export type OwnComparison = {
  needs: StoredNeeds;
  homes: RankedListing[];
  credits: Credits;
  extractoUnavailable: boolean;
  sales?: OwnSales;
  savedIds: string[];
};

const requestSchema = z.strictObject({
  ids: z
    .array(z.string().min(1).max(200))
    .min(1)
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
  unread: (id: string) => boolean,
): Exclude<Opening, Delivery<ComparedHomes>> | undefined {
  const missing = ids.filter((id) => !known.has(id));
  if (missing.length === 0) return undefined;
  if (missing.some((id) => !isSharedHome(id))) notFound();
  const gone = missing.filter((id) => !unread(id));
  if (gone.length > 0) return { status: "homes_gone", ids: gone };
  return { status: "homes_unavailable" };
}

async function compareWithExtras(
  compared: ComparedRentals,
): Promise<ComparedRentals> {
  const addExtras = await extrasFor(
    compared.homes.map(({ listing }) => listing),
  );
  return {
    ...compared,
    homes: compared.homes.map((match) => ({
      ...match,
      listing: addExtras(match.listing),
    })),
  };
}

function pickerHomes(
  search: Parameters<typeof sharedInOptions>[0],
  paidOptions: boolean,
  extraIds: string[],
): RankedListing[] {
  const { listings: homes } = search;
  const own = homes.filter((home) => home.sharedBy === undefined);
  const shared = new Map(
    homes.flatMap((home) =>
      home.sharedBy === undefined ? [] : [[home.id, home] as const],
    ),
  );
  const options = paidOptions ? sharedInOptions(search) : [];
  const chosen = new Map(options.map((home) => [home.id, home]));
  const savedOrCompared = extraIds.flatMap((id) => {
    const home = shared.get(id);
    return home && !chosen.has(id) ? [[id, home] as const] : [];
  });
  return [
    ...own.toReversed(),
    ...new Map([...chosen, ...savedOrCompared]).values(),
  ];
}

function isRentalId(id: string): boolean {
  return (
    isSharedHome(id) &&
    !isSaleHomeId(id) &&
    !id.startsWith(`${extractoProjectsSourceId}/`)
  );
}

async function sharedRentals(ownerId: string, ids: string[]) {
  const wanted = new Set(ids.filter(isRentalId));
  if (wanted.size === 0) return { homes: [], extractoUnavailable: false };
  const { homes, extractoUnavailable } = await homesFor(ownerId, "paid", true);
  return {
    homes: homes.filter(
      (home) => home.sharedBy !== undefined && wanted.has(home.id ?? ""),
    ),
    extractoUnavailable,
  };
}

async function buyingHomes(
  ownerId: string,
  needs: PurchaseNeeds,
  paidOptions: boolean,
  extraIds: string[],
) {
  const [own, ownSales, rentals] = await Promise.all([
    getOwnListings(ownerId),
    getOwnSaleListings(ownerId),
    sharedRentals(ownerId, extraIds),
  ]);
  const { search, salesUnavailable } = await saleSearch(
    needs,
    "paid",
    ownSales,
  );
  const { rate, homes } = assessSales(search);
  const { result } = rankSales(search);
  const options =
    paidOptions && result.status === "ranked" ? result.matches : [];
  const saved = homes
    .filter(({ listing }) => listing.sharedBy === undefined)
    .toReversed();
  const savedOrCompared = homes.filter(({ listing }) =>
    extraIds.includes(listing.id),
  );
  const offered = new Map(
    [...saved, ...options, ...savedOrCompared].map((home) => [
      home.listing.id,
      home,
    ]),
  );
  return {
    homes: [...own.toReversed(), ...rentals.homes],
    sales: { rate, homes: [...offered.values()] },
    extractoUnavailable: salesUnavailable || rentals.extractoUnavailable,
  };
}

function homesIn(ids: string[], currentId: (id: string) => string): string[] {
  return [...new Set(ids.map(currentId))];
}

async function withCurrentIds(credits: Credits, savedIds: string[]) {
  const stored = credits.paid.map(idsIn);
  const codes = await currentIds([...stored.flat(), ...savedIds]);
  if (codes.status === "unavailable")
    return {
      credits,
      comparedIds: stored.flat(),
      savedIds,
      codesUnavailable: true,
    };
  const current = stored.map((ids) => homesIn(ids, codes.currentId));
  const paid = new Set([...credits.paid, ...current.map(comparisonRequest)]);
  return {
    credits: { ...credits, paid: [...paid] },
    comparedIds: current.flat(),
    savedIds: homesIn(savedIds, codes.currentId),
    codesUnavailable: false,
  };
}

export async function getOwnComparison(
  ownerId: string,
): Promise<OwnComparison> {
  const [needs, storedCredits, shortlistCredits, storedSaves] =
    await Promise.all([
      getOwnNeeds(ownerId),
      getCredits(ownerId, "comparison"),
      getCredits(ownerId, "shortlist"),
      listOwnerHomeIds(ownerId),
    ]);
  if (needs.status !== "saved")
    return {
      needs,
      homes: [],
      credits: storedCredits,
      extractoUnavailable: false,
      savedIds: [],
    };
  const { credits, comparedIds, savedIds, codesUnavailable } =
    await withCurrentIds(storedCredits, storedSaves);
  const extraIds = [...savedIds, ...comparedIds];
  const paidOptions = shortlistCredits.paid.includes(requestFor(needs.needs));
  if (isPurchase(needs.needs)) {
    const found = await buyingHomes(
      ownerId,
      needs.needs,
      paidOptions,
      extraIds,
    );
    return {
      needs,
      credits,
      savedIds,
      ...found,
      extractoUnavailable: found.extractoUnavailable || codesUnavailable,
    };
  }
  const [{ homes, extractoUnavailable }, districts, rate] = await Promise.all([
    homesFor(ownerId, "paid", true),
    listDistricts(),
    latestExchangeRate(),
  ]);
  const search = await withDistances({
    needs: needs.needs,
    listings: homes,
    districts,
    rate,
  });
  return {
    needs,
    homes: pickerHomes(search, paidOptions, extraIds),
    credits,
    savedIds,
    extractoUnavailable: extractoUnavailable || codesUnavailable,
  };
}

type Asked = {
  ids: string[];
  request: string;
  currentId: (id: string) => string;
};

async function askedNow(
  ownerId: string,
  ids: string[],
): Promise<
  | ({ status: "current" } & Asked)
  | { status: "homes_unavailable" | "same_home" }
> {
  const shared = ids.some(isExtractoId);
  const paid = shared ? (await getCredits(ownerId, "comparison")).paid : [];
  const codes = await currentIds([...ids, ...paid.flatMap(idsIn)]);
  if (codes.status === "unavailable") return { status: "homes_unavailable" };
  const { currentId } = codes;
  const current = homesIn(ids, currentId);
  const request = comparisonRequest(current);
  const paidRequest = paid.find(
    (stored) =>
      comparisonRequest(homesIn(idsIn(stored), currentId)) === request,
  );
  if (paidRequest !== undefined)
    return { status: "current", ids: current, request: paidRequest, currentId };
  if (ids.length < compareLimits.min)
    throw new Error("One home can't be compared");
  if (current.length < ids.length) return { status: "same_home" };
  return { status: "current", ids: current, request, currentId };
}

async function compareSalesWithAdverts(
  compared: ComparedSales,
): Promise<ComparedSales> {
  const addAdverts = await advertsFor(
    compared.homes.map(({ listing }) => listing),
  );
  return {
    ...compared,
    homes: compared.homes.map((match) => ({
      ...match,
      listing: addAdverts(match.listing),
    })),
  };
}

async function openSales(
  ownerId: string,
  ownSales: SavedSaleListing[],
  { ids, request }: Asked,
  pay: boolean,
): Promise<Opening> {
  const stored = await getOwnNeeds(ownerId);
  if (stored.status !== "saved" || !isPurchase(stored.needs))
    return { status: "no_match" };
  const { search, salesUnavailable } = await saleSearch(
    stored.needs,
    "paid",
    ownSales,
  );
  const compared = compareSales(
    { needs: search.needs, ...assessSales(search) },
    ids,
  );
  const refused = missingStatus(
    ids,
    new Set(compared.homes.map(({ listing }) => listing.id)),
    (id) => salesUnavailable && isSaleHomeId(id),
  );
  if (refused) return refused;
  return deliverResult(ownerId, { kind: "comparison", request, pay }, () =>
    compareSalesWithAdverts(compared),
  );
}

async function openRentals(
  ownerId: string,
  { ids, request }: Asked,
  pay: boolean,
): Promise<Opening> {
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
    (id) => extractoUnavailable && isExtractoHome(id),
  );
  if (refused) return refused;
  if (stored.status !== "saved") return { status: "no_match" };
  const needs = isPurchase(stored.needs)
    ? rentalNeeds(stored.needs)
    : stored.needs;
  const compared = compareHomes(
    await withDistances({ needs, listings: homes, districts, rate }),
    ids,
  );
  return deliverResult(ownerId, { kind: "comparison", request, pay }, () =>
    compareWithExtras(compared),
  );
}

async function refuseMixed(
  ownerId: string,
  others: string[],
): Promise<Opening> {
  const { homes } = await readHomes(ownerId, others);
  const known = new Set(homes.map(({ id }) => id));
  if (others.some((id) => !isSharedHome(id) && !known.has(id))) notFound();
  return { status: "mixed" };
}

export async function openOwnComparison(
  ownerId: string,
  input: unknown,
): Promise<Opening> {
  const { ids, pay } = requestSchema.parse(input);
  const ownSales = await getOwnSaleListings(ownerId);
  const savedSales = new Set(ownSales.map(({ id }) => id));
  const sales = ids.filter(
    (id) => isSaleHomeId(id) || savedSales.has(id),
  ).length;
  if (sales > 0 && sales < ids.length)
    return refuseMixed(
      ownerId,
      ids.filter((id) => !isSaleHomeId(id) && !savedSales.has(id)),
    );
  const asked = await askedNow(ownerId, ids);
  if (asked.status !== "current") return asked;
  const opening = await (sales > 0
    ? openSales(ownerId, ownSales, asked, pay)
    : openRentals(ownerId, asked, pay));
  if (opening.status !== "homes_gone") return opening;
  const gone = new Set(opening.ids);
  return {
    status: "homes_gone",
    ids: ids.filter((id) => gone.has(asked.currentId(id))),
  };
}
