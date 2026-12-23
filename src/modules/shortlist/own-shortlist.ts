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
import { rankListings } from "./rank-listings";
import type { RankedListing, ShortlistResult } from "./schema";
import { sharedHome } from "./shared-home";

export type OwnShortlist = {
  needs: StoredNeeds;
  hasOwnListings: boolean;
  shortlist: ShortlistResult | undefined;
  credits: Credits;
};

export function requestFor({ districts, ...needs }: Needs): string {
  const slugs = districts.slugs.toSorted();
  return createHash("sha256")
    .update(JSON.stringify({ ...needs, districts: { ...districts, slugs } }))
    .digest("hex");
}

type Reader = "site" | "assistant";

export async function homesFor(
  ownerId: string,
  reader: Reader,
): Promise<RankedListing[]> {
  const [own, shared] = await Promise.all([
    getOwnListings(ownerId),
    getActiveSharedListings(),
  ]);
  const allowed = shared.filter(
    ({ source: { allows } }) =>
      allows.paidUse && (reader === "site" || allows.assistant),
  );
  return [...own, ...allowed.map(sharedHome)];
}

export async function rankOwn(
  ownerId: string,
  needs: Needs,
  reader: Reader = "site",
): Promise<ShortlistResult> {
  const [listings, districts, rate] = await Promise.all([
    homesFor(ownerId, reader),
    listDistricts(),
    latestExchangeRate(),
  ]);
  return rankListings({ needs, listings, districts, rate });
}

export async function getOwnShortlist(ownerId: string): Promise<OwnShortlist> {
  const [needs, own, credits] = await Promise.all([
    getOwnNeeds(ownerId),
    getOwnListings(ownerId),
    getCredits(ownerId, "shortlist"),
  ]);
  const page = { needs, hasOwnListings: own.length > 0, credits };
  if (needs.status !== "saved") return { ...page, shortlist: undefined };
  const shortlist = await rankOwn(ownerId, needs.needs);
  const free =
    shortlist.result.status !== "ranked" ||
    credits.paid.includes(requestFor(needs.needs));
  return { ...page, shortlist: free ? shortlist : undefined };
}

export async function openOwnShortlist(
  ownerId: string,
  pay: boolean,
): Promise<Delivery<ShortlistResult>> {
  const stored = await getOwnNeeds(ownerId);
  if (stored.status !== "saved") return { status: "no_match" };
  const { needs } = stored;
  return deliverResult(
    ownerId,
    { kind: "shortlist", request: requestFor(needs), pay },
    async () => {
      const shortlist = await rankOwn(ownerId, needs);
      return shortlist.result.status === "ranked" ? shortlist : null;
    },
  );
}
