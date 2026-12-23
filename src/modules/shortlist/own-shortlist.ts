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

async function rankOwn(
  ownerId: string,
  needs: Needs,
  reader: "site" | "assistant" = "site",
) {
  const [own, shared, districts, rate] = await Promise.all([
    getOwnListings(ownerId),
    getActiveSharedListings(),
    listDistricts(),
    latestExchangeRate(),
  ]);
  const allowed = shared.filter(
    ({ source: { allows } }) =>
      allows.paidUse && (reader === "site" || allows.assistant),
  );
  return rankListings({
    needs,
    listings: [...own, ...allowed.map(sharedHome)],
    districts,
    rate,
  });
}

export type AssistantShortlist =
  | { status: "needs_missing" | "needs_credit" }
  | { status: "shown"; needs: Needs; shortlist: ShortlistResult };

export async function getAssistantShortlist(
  ownerId: string,
): Promise<AssistantShortlist> {
  const stored = await getOwnNeeds(ownerId);
  if (stored.status !== "saved") return { status: "needs_missing" };
  const { needs } = stored;
  const shortlist = await rankOwn(ownerId, needs, "assistant");
  if (shortlist.result.status !== "ranked")
    return { status: "shown", needs, shortlist };
  const { status } = await deliverResult(
    ownerId,
    { kind: "shortlist", request: requestFor(needs), pay: false },
    async () => shortlist,
  );
  return status === "delivered"
    ? { status: "shown", needs, shortlist }
    : { status: "needs_credit" };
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
