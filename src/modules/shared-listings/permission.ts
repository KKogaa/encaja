import "server-only";
import type { ListingSource } from "@/generated/prisma/client";
import { todayInLima, type SharedUse } from "./schema";

export const allowedFor = {
  free: {},
  paid: { allowPaidUse: true },
  assistant: { allowPaidUse: true, allowAssistant: true },
} satisfies Record<SharedUse, Partial<ListingSource>>;

export function activeSource() {
  return {
    withdrawnAt: null,
    OR: [{ expiresOn: null }, { expiresOn: { gte: new Date(todayInLima()) } }],
  };
}
