import type { District } from "@/modules/districts/schema";
import type { ExchangeRate } from "@/modules/exchange-rate/schema";
import type { PurchaseNeeds } from "@/modules/needs/schema";
import { rankSales } from "@/modules/shortlist/rank-sales";
import type { SaleHome } from "@/modules/shortlist/sale-schema";

export function saleMatches(search: {
  needs: PurchaseNeeds;
  listings: SaleHome[];
  districts: District[];
  rate: ExchangeRate | null;
}) {
  const { result, rate } = rankSales({ ...search, limit: Infinity });
  return { matches: result.status === "ranked" ? result.matches : [], rate };
}
