import { z } from "zod";
import { exchangeRateSchema } from "@/modules/exchange-rate/schema";
import { saleFactsSchema } from "@/modules/listings/sale-facts";
import { sourceUrlSchema } from "@/modules/listings/schema";
import {
  currencySchema,
  prioritySchema,
  purchaseNeedsSchema,
} from "@/modules/needs/schema";
import { coordinatesSchema, maxListed } from "./schema";

export const saleNeedKeySchema = purchaseNeedsSchema
  .omit({ operation: true })
  .keyof();

export const saleTotalPriceSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("known"),
    amount: z.number().positive(),
    currency: currencySchema,
  }),
  z.object({ status: z.literal("unknown") }),
]);

export const areaKindSchema = z.enum(["total", "built"]);

export const pricePerM2Schema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("known"),
    amount: z.number().positive(),
    currency: currencySchema,
    areaKind: areaKindSchema,
    areaM2: z.number().positive(),
  }),
  z.object({
    status: z.literal("unknown"),
    reason: z.enum(["missing_price", "missing_area"]),
  }),
]);

export const saleCheckSchema = z.object({
  need: saleNeedKeySchema,
  priority: prioritySchema,
  outcome: z.enum(["met", "broken", "unknown"]),
});

const saleClaimSchema = z.object({
  need: saleNeedKeySchema,
  priority: prioritySchema,
  text: z.string().min(1).max(160),
});
const saleClaimsSchema = z
  .array(saleClaimSchema)
  .max(saleNeedKeySchema.options.length);

export const saleExplanationSchema = z.object({
  unknowns: saleClaimsSchema,
  tradeoffs: saleClaimsSchema,
  reasons: saleClaimsSchema,
  pricePerM2: pricePerM2Schema,
  pricePerM2Text: z.string().min(1).max(120),
  maintenanceText: z.string().min(1).max(120).nullable(),
});

export const saleHomeSchema = z.object({
  id: z.string(),
  facts: saleFactsSchema,
  source: z.object({ url: sourceUrlSchema.nullable() }),
  sharedBy: z.string().optional(),
  lastSeenAt: z.coerce.date().optional(),
  coordinates: coordinatesSchema.optional(),
});

export const saleMatchSchema = z.object({
  listing: saleHomeSchema,
  totalPrice: saleTotalPriceSchema,
  pricePerM2: pricePerM2Schema,
  unconfirmed: z.boolean(),
  checks: z.array(saleCheckSchema),
  explanation: saleExplanationSchema,
});

export const saleShortlistSchema = z.object({
  rate: z.union([
    exchangeRateSchema,
    z.literal("not_needed"),
    z.literal("unavailable"),
  ]),
  result: z.discriminatedUnion("status", [
    z.object({ status: z.literal("no_listings") }),
    z.object({
      status: z.literal("ranked"),
      matches: z.array(saleMatchSchema).min(1).max(maxListed),
    }),
    z.object({
      status: z.literal("nothing_fits"),
      need: saleNeedKeySchema,
      excluded: z.int().positive(),
      total: z.int().positive(),
    }),
  ]),
});

export type SaleNeedKey = z.infer<typeof saleNeedKeySchema>;
export type AreaKind = z.infer<typeof areaKindSchema>;
export type SaleTotalPrice = z.infer<typeof saleTotalPriceSchema>;
export type PricePerM2 = z.infer<typeof pricePerM2Schema>;
export type SaleCheck = z.infer<typeof saleCheckSchema>;
export type SaleClaim = z.infer<typeof saleClaimSchema>;
export type SaleExplanation = z.infer<typeof saleExplanationSchema>;
export type SaleHome = z.infer<typeof saleHomeSchema>;
export type SaleMatch = z.infer<typeof saleMatchSchema>;
export type SaleShortlistResult = z.infer<typeof saleShortlistSchema>;
