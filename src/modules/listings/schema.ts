import { z } from "zod";
import { currencySchema } from "@/modules/needs/schema";

const moneySchema = z.object({
  amount: z.number().positive(),
  currency: currencySchema.nullable(),
});

export const factsSchema = z.object({
  rent: moneySchema.nullable(),
  maintenance: z.union([moneySchema, z.literal("included")]).nullable(),
  areaM2: z.number().positive().nullable(),
  bedrooms: z.int().nonnegative().nullable(),
  district: z.string().min(1).max(60).nullable(),
});

export const sourceUrlSchema = z.url({ protocol: /^https?$/ }).max(2048);

export const listingSchema = z.object({
  facts: factsSchema,
  source: z.object({
    kind: z.literal("pasted"),
    permission: z.literal("none"),
    url: sourceUrlSchema.nullable(),
  }),
});

export const listingsSchema = z.array(listingSchema);

export type Money = z.infer<typeof moneySchema>;
export type Facts = z.infer<typeof factsSchema>;
export type Listing = z.infer<typeof listingSchema>;
