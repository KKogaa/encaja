import { z } from "zod";
import { exchangeRateSchema } from "@/modules/exchange-rate/schema";
import { listingSchema } from "@/modules/listings/schema";
import {
  currencySchema,
  needsSchema,
  prioritySchema,
} from "@/modules/needs/schema";

export const maxMatches = 5;

export const needKeySchema = needsSchema.keyof();
export const monthlyCostSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("complete"),
    amount: z.number().positive(),
    currency: currencySchema,
  }),
  z.object({
    status: z.literal("incomplete"),
    amount: z.number().positive(),
    currency: currencySchema,
  }),
  z.object({ status: z.literal("unknown") }),
]);

export const checkSchema = z.object({
  need: needKeySchema,
  priority: prioritySchema,
  outcome: z.enum(["met", "broken", "unknown"]),
});

export const matchSchema = z.object({
  listing: z.intersection(
    listingSchema,
    z.object({ id: z.string().optional() }),
  ),
  cost: monthlyCostSchema,
  checks: z.array(checkSchema),
});

export const shortlistSchema = z.object({
  rate: z.union([
    exchangeRateSchema,
    z.literal("not_needed"),
    z.literal("unavailable"),
  ]),
  result: z.discriminatedUnion("status", [
    z.object({ status: z.literal("no_listings") }),
    z.object({
      status: z.literal("ranked"),
      matches: z.array(matchSchema).min(1).max(maxMatches),
    }),
    z.object({
      status: z.literal("nothing_fits"),
      need: needKeySchema,
      excluded: z.int().positive(),
      total: z.int().positive(),
    }),
  ]),
});

export type NeedKey = z.infer<typeof needKeySchema>;
export type MonthlyCost = z.infer<typeof monthlyCostSchema>;
export type Check = z.infer<typeof checkSchema>;
export type Match = z.infer<typeof matchSchema>;
export type ShortlistResult = z.infer<typeof shortlistSchema>;
