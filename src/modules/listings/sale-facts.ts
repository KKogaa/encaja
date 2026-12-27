import { z } from "zod";
import { currencySchema } from "@/modules/needs/schema";

const positiveNumber = z.number().positive();

const moneySchema = z.object({
  amount: positiveNumber,
  currency: currencySchema.nullable(),
});

export const propertyTypeSchema = z.enum(["apartment", "house"]);
export const saleConditionSchema = z.enum(["new", "resale"]);
export const salePriceSchema = moneySchema;

export const saleFactsSchema = z.object({
  propertyType: propertyTypeSchema.nullable().default(null),
  salePrice: salePriceSchema.nullable(),
  maintenance: z.union([moneySchema, z.literal("included")]).nullable(),
  areaM2: positiveNumber.nullable(),
  builtAreaM2: positiveNumber.nullable(),
  ageYears: z.int().nonnegative().nullable(),
  saleCondition: saleConditionSchema.nullable(),
  bedrooms: z.int().nonnegative().nullable(),
  district: z.string().min(1).max(60).nullable(),
  balcony: z.boolean().nullable(),
  parking: z.boolean().nullable(),
  petsAllowed: z.boolean().nullable(),
  furnished: z.boolean().nullable(),
  address: z.string().min(1).max(200).nullable(),
});

export type PropertyType = z.infer<typeof propertyTypeSchema>;
export type SaleCondition = z.infer<typeof saleConditionSchema>;
export type SalePrice = z.infer<typeof salePriceSchema>;
export type SaleFacts = z.infer<typeof saleFactsSchema>;
