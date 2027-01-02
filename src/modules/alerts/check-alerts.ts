import "server-only";
import { deliverResult } from "@/modules/credits/data";
import { listDistricts } from "@/modules/districts/data";
import type { District } from "@/modules/districts/schema";
import { latestExchangeRate } from "@/modules/exchange-rate/data";
import type { ExchangeRate } from "@/modules/exchange-rate/schema";
import { getOwnNeeds } from "@/modules/needs/data";
import { isPurchase, type SearchNeeds } from "@/modules/needs/schema";
import { currentIds } from "@/modules/shared-listings/current-ids";
import { withDistances } from "@/modules/shortlist/home-distances";
import { activeSaleHomes } from "@/modules/shortlist/own-sales";
import {
  assessListings,
  ofAskedKind,
  possibleMatches,
} from "@/modules/shortlist/rank-listings";
import type { SaleHome } from "@/modules/shortlist/sale-schema";
import type { SharedHome } from "@/modules/shortlist/schema";
import {
  alertableHomes,
  alertRefusal,
  findDigestWithAny,
  listAlertOwners,
  saveDigest,
  sentHomeIds,
  sentToAnyone,
  type NewDigest,
} from "./data";
import { meetsEveryMust } from "./met-musts";
import { saleMatches } from "./sale-matches";
import type { AlertOutcome, AlertRun } from "./schema";

type Market = {
  homes: SharedHome[];
  sales: SaleHome[];
  districts: District[];
  rate: ExchangeRate | null;
  currentId: (id: string) => string;
};

async function matchesFor(
  needs: SearchNeeds,
  seen: Set<string>,
  { homes, sales, districts, rate, currentId }: Market,
) {
  const unsent = ({ id = "" }: { id?: string }) =>
    !seen.has(id) && !seen.has(currentId(id));
  if (isPurchase(needs)) {
    const listings = sales.filter(unsent);
    return saleMatches({ needs, listings, districts, rate }).matches;
  }
  const listings = ofAskedKind(needs, homes.filter(unsent));
  const search = await withDistances({ needs, listings, districts, rate });
  return possibleMatches(assessListings(search).homes);
}

async function findNewHomes(
  ownerId: string,
  id: string,
  market: Market,
): Promise<NewDigest | null> {
  const stored = await getOwnNeeds(ownerId);
  if (stored.status !== "saved") return null;
  const { needs } = stored;
  const sent = await sentHomeIds(ownerId);
  const seen = new Set([...sent, ...sent.map(market.currentId)]);
  const matches = await matchesFor(needs, seen, market);
  const homeIds = matches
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
  const [owners, shared, sales, districts, rate] = await Promise.all([
    listAlertOwners(),
    alertableHomes(),
    activeSaleHomes("paid"),
    listDistricts(),
    latestExchangeRate(),
  ]);
  if (shared.extractoUnavailable || sales.salesUnavailable)
    return { status: "homes_unavailable" };
  const listed = [...shared.homes, ...sales.homes].flatMap(
    ({ id }) => id ?? [],
  );
  const codes = await currentIds([...(await sentToAnyone()), ...listed]);
  if (codes.status === "unavailable") return { status: "homes_unavailable" };
  const market = {
    homes: shared.homes,
    sales: sales.homes,
    districts,
    rate,
    currentId: codes.currentId,
  };
  const outcomes: AlertOutcome[] = [];
  for (const ownerId of owners)
    outcomes.push(await checkAccount(ownerId, market));
  return { status: "checked", outcomes };
}
