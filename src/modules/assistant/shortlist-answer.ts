import "server-only";
import {
  assistantRefusal,
  deliverResult,
  type LimitedCall,
} from "@/modules/credits/data";
import { getOwnNeeds } from "@/modules/needs/data";
import { rankOwn, requestFor } from "@/modules/shortlist/own-shortlist";
import type { ShortlistResult } from "@/modules/shortlist/schema";
import { getDb } from "@/server/db";
import {
  needsMissingText,
  refusalText,
  savedHidden,
  savedText,
  shortlistText,
} from "./shortlist-text";
import {
  canStillShow,
  findSavedResult,
  getDailyLimit,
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
  if (saved)
    return (await canStillShow(ownerId, saved))
      ? savedText(saved)
      : savedHidden;
  if (!needs || !request) return needsMissingText(siteUrl);

  const shortlist = await rankOwn(ownerId, needs, "assistant");
  const answer = shortlistText(shortlist, needs.budget.currency, siteUrl);
  if (shortlist.result.status !== "ranked") return answer;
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
