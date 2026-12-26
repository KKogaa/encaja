import "server-only";
import {
  assistantRefusal,
  deliverResult,
  getCredits,
  type LimitedCall,
} from "@/modules/credits/data";
import { getOwnNeeds } from "@/modules/needs/data";
import { rankOwn, requestFor } from "@/modules/shortlist/own-shortlist";
import type { ShortlistResult } from "@/modules/shortlist/schema";
import { getDb } from "@/server/db";
import {
  needsMissingText,
  notLoadedText,
  partialText,
  refusalText,
  savedHidden,
  savedText,
  shortlistText,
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
  if (extractoUnavailable)
    return !ranked || (await hasPaid(ownerId, request))
      ? partialText(answer)
      : notLoadedText;
  if (!ranked) return answer;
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
      return delivery.result === fresh ? answer : savedText(delivery.result);
    case "no_match":
      return answer;
    default:
      return refusalText(
        delivery.status,
        await getDailyLimit(ownerId),
        siteUrl,
      );
  }
}
