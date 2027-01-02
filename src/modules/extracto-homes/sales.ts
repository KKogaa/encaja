import "server-only";
import { activeSource, allowedFor } from "@/modules/shared-listings/permission";
import {
  extractoSalesSourceId,
  type SharedUse,
} from "@/modules/shared-listings/schema";
import { getDb } from "@/server/db";
import { readExtractoSales } from "./data";
import type { ExtractoSale } from "./schema";

export type ExtractoSaleListings = {
  homes: ExtractoSale[];
  salesUnavailable: boolean;
  notConnected?: boolean;
  invalidCodes?: string[];
  source: {
    name: string;
    allows: { photos: boolean; paidUse: boolean; assistant: boolean };
  } | null;
};

export async function getActiveExtractoSales({
  use,
  codes,
}: {
  use: SharedUse;
  codes?: string[];
}): Promise<ExtractoSaleListings> {
  const permission = await getDb().listingSource.findFirst({
    where: {
      id: extractoSalesSourceId,
      ...activeSource(),
      ...allowedFor[use],
    },
  });
  if (!permission) return { homes: [], salesUnavailable: false, source: null };
  const source = {
    name: permission.name,
    allows: {
      photos: permission.allowPhotos,
      paidUse: permission.allowPaidUse,
      assistant: permission.allowAssistant,
    },
  };
  const result = await readExtractoSales(codes);
  if (result.status === "unavailable")
    return { homes: [], salesUnavailable: true, source };
  if (result.status === "not-connected")
    return { homes: [], salesUnavailable: false, notConnected: true, source };
  return {
    homes: result.homes,
    salesUnavailable: false,
    ...(result.invalidCodes && { invalidCodes: result.invalidCodes }),
    source,
  };
}
