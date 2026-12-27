import "server-only";
import { deliverResult } from "@/modules/credits/data";
import { listDistricts } from "@/modules/districts/data";
import type { District } from "@/modules/districts/schema";
import { latestExchangeRate } from "@/modules/exchange-rate/data";
import type { ExchangeRate } from "@/modules/exchange-rate/schema";
import { getOwnNeeds } from "@/modules/needs/data";
import { isPurchase } from "@/modules/needs/schema";
import {
  assessListings,
  ofAskedKind,
  possibleMatches,
} from "@/modules/shortlist/rank-listings";
import type { SharedHome } from "@/modules/shortlist/schema";
import {
  alertableHomes,
  alertRefusal,
  findDigestWithAny,
  listAlertOwners,
  saveDigest,
  sentHomeIds,
  type NewDigest,
} from "./data";
import { meetsEveryMust } from "./met-musts";
import type { AlertOutcome, AlertRun } from "./schema";

type Market = {
  homes: SharedHome[];
  districts: District[];
  rate: ExchangeRate | null;
};

async function findNewHomes(
  ownerId: string,
  id: string,
  { homes, districts, rate }: Market,
): Promise<NewDigest | null> {
  const stored = await getOwnNeeds(ownerId);
  if (stored.status !== "saved" || isPurchase(stored.needs)) return null;
  const { needs } = stored;
  const sent = await sentHomeIds(ownerId);
  const listings = ofAskedKind(
    needs,
    homes.filter((home) => !sent.has(home.id)),
  );
  const assessed = assessListings({ needs, listings, districts, rate });
  const homeIds = possibleMatches(assessed.homes)
    .filter(meetsEveryMust)
    .flatMap(({ listing }) => listing.id ?? []);
  return homeIds.length > 0 ? { id, needs, homeIds } : null;
}

async function sendDigest(
  ownerId: string,
  market: Market,
): Promise<AlertOutcome> {
  const id = crypto.randomUUID();
  const delivery = await deliverResult<NewDigest>(
    ownerId,
    { kind: "alert", request: id, pay: true },
    () => findNewHomes(ownerId, id, market),
    {
      byAssistant: false,
      refusal: (db) => alertRefusal(db, ownerId),
      findSaved: (db, { homeIds }) => findDigestWithAny(db, ownerId, homeIds),
      save: (db, digest) => saveDigest(db, ownerId, digest),
    },
  );
  switch (delivery.status) {
    case "delivered":
      return delivery.result.id === id ? "sent" : "already_sent";
    case "needs_credit":
    case "daily_limit":
      throw new Error(`An alert can't end with ${delivery.status}`);
    default:
      return delivery.status;
  }
}

async function checkAccount(
  ownerId: string,
  market: Market,
): Promise<AlertOutcome> {
  try {
    return await sendDigest(ownerId, market);
  } catch (error) {
    console.error("An account's alert check failed", error);
    return "failed";
  }
}

export async function checkAlerts(): Promise<AlertRun> {
  const [owners, shared, districts, rate] = await Promise.all([
    listAlertOwners(),
    alertableHomes(),
    listDistricts(),
    latestExchangeRate(),
  ]);
  if (shared.extractoUnavailable) return { status: "homes_unavailable" };
  const market = { homes: shared.homes, districts, rate };
  const outcomes: AlertOutcome[] = [];
  for (const ownerId of owners)
    outcomes.push(await checkAccount(ownerId, market));
  return { status: "checked", outcomes };
}
