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
import type { ShortlistResult } from "./schema";
import { sharedHome } from "./shared-home";

export type OwnShortlist = {
  needs: StoredNeeds;
  hasOwnListings: boolean;
  shortlist: ShortlistResult | undefined;
  credits: Credits;
};

function requestFor({ districts, ...needs }: Needs): string {
  const slugs = districts.slugs.toSorted();
  return createHash("sha256")
    .update(JSON.stringify({ ...needs, districts: { ...districts, slugs } }))
    .digest("hex");
}

async function rankOwn(ownerId: string, needs: Needs) {
  const [own, shared, districts, rate] = await Promise.all([
    getOwnListings(ownerId),
    getActiveSharedListings(),
    listDistricts(),
    latestExchangeRate(),
  ]);
  const payable = shared.filter(({ source }) => source.allows.paidUse);
  return rankListings({
    needs,
    listings: [...own, ...payable.map(sharedHome)],
    districts,
    rate,
  });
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
