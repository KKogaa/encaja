import { z } from "zod";
import { todayInLima } from "@/lib/today-in-lima";
import type { Facts } from "@/modules/listings/schema";
import type { Coordinates } from "@/modules/shortlist/schema";
import { redactContacts } from "@/server/ai/redact";

export { todayInLima };

export function startOfTodayInLima(): Date {
  return new Date(`${todayInLima()}T00:00:00-05:00`);
}

export function startOfMonthInLima(): Date {
  return new Date(`${todayInLima().slice(0, 7)}-01T00:00:00-05:00`);
}

export const expiryDateSchema = z.iso
  .date()
  .refine((date) => date >= todayInLima());

export const sourceIdPattern = /^[a-z0-9-]{1,40}$/;

export const sourceRecordSchema = z.object({
  id: z.string().regex(sourceIdPattern),
  name: z.string().trim().min(1).max(80).transform(redactContacts),
  evidence: z.string().trim().min(1).max(200),
  grantedOn: z.iso.date(),
  expiresOn: expiryDateSchema.optional(),
  allowPhotos: z.boolean().default(false),
  allowPaidUse: z.boolean().default(false),
  allowAssistant: z.boolean().default(false),
});

export type SourceRecord = z.infer<typeof sourceRecordSchema>;

export const extractoSourceId = "extracto";
export const extractoSalesSourceId = "extracto-sales";
export const extractoProjectsSourceId = "extracto-projects";

export type ImportedListing = {
  code: string;
  facts: Facts;
  url: string | null;
};

export type SharedListing = ImportedListing & {
  sourceId: string;
  source: {
    name: string;
    allows: { photos: boolean; paidUse: boolean; assistant: boolean };
  };
  importedAt: Date | null;
  lastSeenAt: Date | null;
  address?: string;
  coordinates?: Coordinates;
};

export type SharedUse = "free" | "paid" | "assistant";

export type SharedListings = {
  listings: SharedListing[];
  extractoUnavailable: boolean;
};

export type RowError = { row: number; message: string };
