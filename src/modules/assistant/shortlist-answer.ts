import "server-only";
import { creditsConfig } from "@/modules/credits/config";
import {
  assistantRefusal,
  deliverResult,
  getBalance,
  getCredits,
  type Charge,
  type LimitedCall,
} from "@/modules/credits/data";
import { refusals } from "@/modules/credits/labels";
import type { Refusal } from "@/modules/credits/schema";
import { getOwnNeeds } from "@/modules/needs/data";
import { lowestPrice } from "@/modules/purchases/config";
import { rankOwn, requestFor } from "@/modules/shortlist/own-shortlist";
import type { ShortlistResult } from "@/modules/shortlist/schema";
import { getDb } from "@/server/db";
import {
  alreadyPaidText,
  chargeText,
  mustPayText,
  needsMissingText,
  notLoadedText,
  partialText,
  savedHidden,
  savedText,
  shortlistText,
  uncharged,
} from "./shortlist-text";
import {
  findSavedResult,
  getDailyLimit,
  savedResultStatus,
  saveResult,
  type SavedResult,
} from "./spending";

export type Payment = { operationId: string | undefined };

function shownHomeIds({ result }: ShortlistResult): string[] {
  if (result.status !== "ranked") return [];
  return result.matches.flatMap(({ listing }) => listing.id ?? []);
}

function paidCall(
  ownerId: string,
  { operationId }: Payment,
  request: string,
): LimitedCall<SavedResult> {
  const operation = { ownerId, operationId, request };
  return {
    byAssistant: true,
    refusal: async (db) =>
      assistantRefusal(db, ownerId, await getDailyLimit(ownerId, db)),
    findSaved: (db) => findSavedResult(db, operation),
    save: (db, result) => saveResult(db, operation, result),
  };
}

async function savedAnswer(
  ownerId: string,
  saved: SavedResult,
): Promise<string> {
  switch (await savedResultStatus(ownerId, saved)) {
    case "available":
      return savedText(saved);
    case "not_loaded":
      return notLoadedText;
    case "gone":
      return savedHidden;
  }
}

async function refusedText(
  refusal: Refusal,
  ownerId: string,
  siteUrl: string,
): Promise<string> {
  if (refusal === "busy" || refusal === "alert_limit") return refusals[refusal];
  const balance = await getBalance(ownerId);
  const dailyLimit = await getDailyLimit(ownerId);
  const limited = await assistantRefusal(getDb(), ownerId, dailyLimit);
  return mustPayText(
    {
      balance,
      dailyLimit,
      limitUsed: limited === "daily_limit",
      includedChanges: creditsConfig().refinements.shortlist,
      priceFrom: lowestPrice(),
    },
    siteUrl,
  );
}

async function spentText(
  ownerId: string,
  charge: Charge | undefined,
): Promise<string> {
  if (!charge) return alreadyPaidText;
  return chargeText(charge, await getCredits(ownerId, "shortlist"));
}

async function hasPaid(ownerId: string, request: string): Promise<boolean> {
  const { paid } = await getCredits(ownerId, "shortlist");
  return paid.includes(request);
}

export async function shortlistAnswer(
  ownerId: string,
  siteUrl: string,
  payment?: Payment,
): Promise<string> {
  const stored = await getOwnNeeds(ownerId);
  const needs = stored.status === "saved" ? stored.needs : undefined;
  const request = needs && requestFor(needs);
  const saved =
    payment &&
    (await findSavedResult(getDb(), { ownerId, request, ...payment }));
  if (saved) return savedAnswer(ownerId, saved);
  if (!needs || !request) return needsMissingText(siteUrl);

  const { shortlist, extractoUnavailable } = await rankOwn(
    ownerId,
    needs,
    "assistant",
  );
  const answer = shortlistText(shortlist, needs.budget.currency, siteUrl);
  const ranked = shortlist.result.status === "ranked";
  const unranked = `${answer}\n\n${uncharged}`;
  if (extractoUnavailable) {
    if (!ranked) return partialText(unranked);
    return (await hasPaid(ownerId, request))
      ? partialText(`${alreadyPaidText}\n\n${answer}`)
      : notLoadedText;
  }
  if (!ranked) return unranked;
  const fresh = {
    answer,
    homeIds: shownHomeIds(shortlist),
    createdAt: new Date(),
  };
  const delivery = await deliverResult<SavedResult>(
    ownerId,
    { kind: "shortlist", request, pay: payment !== undefined },
    async () => fresh,
    payment && paidCall(ownerId, payment, request),
  );
  switch (delivery.status) {
    case "delivered":
      return delivery.result === fresh
        ? `${await spentText(ownerId, delivery.charge)}\n\n${answer}`
        : savedText(delivery.result);
    case "no_match":
      return unranked;
    default:
      return refusedText(delivery.status, ownerId, siteUrl);
  }
}
