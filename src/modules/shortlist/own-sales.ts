import "server-only";
import { deliverResult, getCredits } from "@/modules/credits/data";
import { listDistricts } from "@/modules/districts/data";
import { latestExchangeRate } from "@/modules/exchange-rate/data";
import { getActiveExtractoSales } from "@/modules/extracto-homes/sales";
import type { ExtractoSale } from "@/modules/extracto-homes/schema";
import { getOwnSaleListings } from "@/modules/listings/data";
import type { SavedSaleListing } from "@/modules/listings/sale-listing";
import type { PurchaseNeeds } from "@/modules/needs/schema";
import {
  extractoSalesSourceId,
  type SharedUse,
} from "@/modules/shared-listings/schema";
import { salesWithAdverts } from "./home-adverts";
import { rankSales } from "./rank-sales";
import { requestFor } from "./request-for";
import type { SaleHome, SaleShortlistResult } from "./sale-schema";
import { maxListed, maxMatches } from "./schema";

export type SalesSelection = {
  sales: SaleShortlistResult;
  salesUnavailable: boolean;
};

export type SalesOpening =
  | { status: "delivered"; sales: SaleShortlistResult; charge?: Charge }
  | { status: "no_match"; sales: SaleShortlistResult }
  | { status: "homes_unavailable" }
  | { status: Refused };

type Delivered = Awaited<ReturnType<typeof deliverResult<SaleShortlistResult>>>;
type Charge = Extract<Delivered, { status: "delivered" }>["charge"];
type Refused = Exclude<Delivered["status"], "delivered" | "no_match">;

export function saleHomeId(code: string): string {
  return `${extractoSalesSourceId}/${code}`;
}

export function isSaleHomeId(id: string): boolean {
  return id.startsWith(saleHomeId(""));
}

export function saleHome(
  { code, facts, url, lastSeenAt, coordinates }: ExtractoSale,
  sourceName: string,
): SaleHome {
  return {
    id: saleHomeId(code),
    facts,
    source: { url },
    sharedBy: sourceName,
    lastSeenAt,
    ...(coordinates && { coordinates }),
  };
}

export async function activeSaleHomes(use: SharedUse) {
  const { homes, salesUnavailable, source } = await getActiveExtractoSales({
    use,
  });
  return {
    homes: source ? homes.map((home) => saleHome(home, source.name)) : [],
    salesUnavailable,
  };
}

function ownSaleHome({ id, facts, source }: SavedSaleListing): SaleHome {
  return { id, facts, source: { url: source.url } };
}

export async function saleSearch(
  needs: PurchaseNeeds,
  use: SharedUse,
  own: SavedSaleListing[] = [],
) {
  const [{ homes, salesUnavailable }, districts, rate] = await Promise.all([
    activeSaleHomes(use),
    listDistricts(),
    latestExchangeRate(),
  ]);
  const chosen = new Set(needs.districts?.slugs);
  const slugs = districts
    .map(({ slug }) => slug)
    .filter((slug) => chosen.has(slug));
  const search = {
    needs: {
      ...needs,
      ...(needs.districts && { districts: { ...needs.districts, slugs } }),
    },
    listings: [...own.map(ownSaleHome), ...homes],
    districts,
    rate,
  };
  return { search, salesUnavailable };
}

export async function rankSalesFor(
  needs: PurchaseNeeds,
  use: SharedUse,
  own: SavedSaleListing[] = [],
  limit = maxMatches,
): Promise<SalesSelection> {
  const { search, salesUnavailable } = await saleSearch(needs, use, own);
  const sales = await salesWithAdverts(rankSales({ ...search, limit }));
  return { sales, salesUnavailable };
}

export async function openSalesFor(
  ownerId: string,
  needs: PurchaseNeeds,
  pay: boolean,
  onlyIfPaid = false,
  signal?: AbortSignal,
): Promise<SalesOpening> {
  const { sales, salesUnavailable } = await rankSalesFor(
    needs,
    "paid",
    await getOwnSaleListings(ownerId),
    maxListed,
  );
  if (salesUnavailable) return { status: "homes_unavailable" };
  if (sales.result.status !== "ranked") return { status: "no_match", sales };
  const request = requestFor(needs);
  if (onlyIfPaid) {
    const { paid } = await getCredits(ownerId, "shortlist");
    if (!paid.includes(request)) return { status: "needs_credit" };
  }
  const delivery = await deliverResult(
    ownerId,
    { kind: "shortlist", request, pay },
    async () => {
      signal?.throwIfAborted();
      return sales;
    },
  );
  if (delivery.status === "delivered")
    return {
      status: "delivered",
      sales: delivery.result,
      charge: delivery.charge,
    };
  if (delivery.status === "no_match") return { status: "no_match", sales };
  return { status: delivery.status };
}
