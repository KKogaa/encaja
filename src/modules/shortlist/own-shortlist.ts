import "server-only";
import { createHash } from "node:crypto";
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
import type { Needs } from "@/modules/needs/schema";
import type { StoredNeeds } from "@/modules/needs/storage";
import { getActiveSharedListings } from "@/modules/shared-listings/data";
import type { SharedUse } from "@/modules/shared-listings/schema";
import { roomAlternatives } from "./alternatives";
import { shortlistWithPhotos } from "./home-photos";
import { rankListings } from "./rank-listings";
import type { RankedListing, ShortlistResult } from "./schema";
import { sharedHome } from "./shared-home";

export type OwnShortlist = {
  needs: StoredNeeds;
  hasOwnListings: boolean;
  shortlist: ShortlistResult | undefined;
  credits: Credits;
  extractoUnavailable: boolean;
};

export type Opening =
  | Exclude<Delivery<ShortlistResult>, { status: "no_match" }>
  | { status: "no_match"; shortlist: ShortlistResult }
  | { status: "homes_unavailable" };

export function requestFor({ districts, ...needs }: Needs): string {
  const slugs = districts.slugs.toSorted();
  return createHash("sha256")
    .update(JSON.stringify({ ...needs, districts: { ...districts, slugs } }))
    .digest("hex");
}

type OwnUse = Exclude<SharedUse, "free">;

export async function homesFor(
  ownerId: string,
  use: OwnUse,
  rooms?: boolean,
): Promise<{ homes: RankedListing[]; extractoUnavailable: boolean }> {
  const [own, { listings, extractoUnavailable }] = await Promise.all([
    getOwnListings(ownerId),
    getActiveSharedListings({ use, rooms }),
  ]);
  return { homes: [...own, ...listings.map(sharedHome)], extractoUnavailable };
}

export async function rankOwn(
  ownerId: string,
  needs: Needs,
  use: OwnUse = "paid",
): Promise<{ shortlist: ShortlistResult; extractoUnavailable: boolean }> {
  const [{ homes, extractoUnavailable }, districts, rate] = await Promise.all([
    homesFor(ownerId, use, needs.homeKind !== undefined),
    listDistricts(),
    latestExchangeRate(),
  ]);
  const search = { needs, listings: homes, districts, rate };
  const alternatives = roomAlternatives(search);
  const shortlist = {
    ...rankListings(search),
    ...(alternatives && { alternatives }),
  };
  return { shortlist, extractoUnavailable };
}

export async function getOwnShortlist(ownerId: string): Promise<OwnShortlist> {
  const [needs, own, credits] = await Promise.all([
    getOwnNeeds(ownerId),
    getOwnListings(ownerId),
    getCredits(ownerId, "shortlist"),
  ]);
  const page = { needs, hasOwnListings: own.length > 0, credits };
  if (needs.status !== "saved")
    return { ...page, shortlist: undefined, extractoUnavailable: false };
  const { shortlist, extractoUnavailable } = await rankOwn(
    ownerId,
    needs.needs,
  );
  const free =
    shortlist.result.status !== "ranked" ||
    credits.paid.includes(requestFor(needs.needs));
  return {
    ...page,
    shortlist: free ? await shortlistWithPhotos(shortlist) : undefined,
    extractoUnavailable,
  };
}

export async function openShortlistFor(
  ownerId: string,
  needs: Needs,
  pay: boolean,
  onlyIfPaid = false,
  signal?: AbortSignal,
): Promise<Opening> {
  const { shortlist, extractoUnavailable } = await rankOwn(ownerId, needs);
  if (extractoUnavailable) return { status: "homes_unavailable" };
  if (shortlist.result.status !== "ranked")
    return { status: "no_match", shortlist };
  if (onlyIfPaid) {
    const { paid } = await getCredits(ownerId, "shortlist");
    if (!paid.includes(requestFor(needs))) return { status: "needs_credit" };
  }
  const delivery = await deliverResult(
    ownerId,
    { kind: "shortlist", request: requestFor(needs), pay },
    async () => {
      signal?.throwIfAborted();
      return shortlist;
    },
  );
  return delivery.status === "no_match" ? { ...delivery, shortlist } : delivery;
}

export async function openOwnShortlist(
  ownerId: string,
  pay: boolean,
): Promise<Opening | { status: "no_match" }> {
  const stored = await getOwnNeeds(ownerId);
  if (stored.status !== "saved") return { status: "no_match" };
  return openShortlistFor(ownerId, stored.needs, pay);
}
