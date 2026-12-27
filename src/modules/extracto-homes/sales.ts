import "server-only";
import type { ListingSource } from "@/generated/prisma/client";
import { todayInLima, type SharedUse } from "@/modules/shared-listings/schema";
import { getDb } from "@/server/db";
import { readExtractoSales } from "./data";
import type { ExtractoSale } from "./schema";

export const extractoSalesSourceId = "extracto-sales";

const allowedFor = {
  free: {},
  paid: { allowPaidUse: true },
  assistant: { allowPaidUse: true, allowAssistant: true },
} satisfies Record<SharedUse, Partial<ListingSource>>;

function activeSource() {
  return {
    withdrawnAt: null,
    OR: [{ expiresOn: null }, { expiresOn: { gte: new Date(todayInLima()) } }],
  };
}

export type ExtractoSaleListings = {
  homes: ExtractoSale[];
  salesUnavailable: boolean;
  source: {
    name: string;
    allows: { photos: boolean; paidUse: boolean; assistant: boolean };
  } | null;
};

export async function getActiveExtractoSales({
  use,
}: {
  use: SharedUse;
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
  const result = await readExtractoSales();
  if (result.status === "unavailable")
    return { homes: [], salesUnavailable: true, source };
  if (result.status === "not-connected")
    return { homes: [], salesUnavailable: false, source };
  return { homes: result.homes, salesUnavailable: false, source };
}
