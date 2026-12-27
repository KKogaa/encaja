import { z } from "zod";
import { saleFactsSchema, type SaleFacts } from "./sale-facts";
import { sourceUrlSchema } from "./schema";

export const saleFactKeySchema = saleFactsSchema.keyof();

export const saleListingSchema = z
  .object({
    facts: saleFactsSchema,
    providedByRenter: z.array(saleFactKeySchema).default([]),
    source: z.object({
      kind: z.enum(["pasted", "manual"]),
      permission: z.literal("none"),
      url: sourceUrlSchema.nullable(),
    }),
  })
  .superRefine(({ facts, source }, context) => {
    if (source.kind !== "manual") return;
    if (!facts.salePrice?.currency)
      context.addIssue({
        code: "custom",
        path: ["facts", "salePrice"],
        message: "Falta el precio y su moneda.",
      });
    if (!facts.district)
      context.addIssue({
        code: "custom",
        path: ["facts", "district"],
        message: "Falta el distrito.",
      });
  });

export const saleListingsSchema = z.array(saleListingSchema);

export const saleCorrectionSchema = z.object({
  id: z.string().min(1).max(64),
  before: saleFactsSchema,
  facts: saleFactsSchema,
});

export type SaleListing = z.infer<typeof saleListingSchema>;
export type SavedSaleListing = SaleListing & { id: string };
export type SaleCorrection = z.infer<typeof saleCorrectionSchema>;

export const nothingStatedForSale: SaleFacts = {
  propertyType: null,
  salePrice: null,
  maintenance: null,
  areaM2: null,
  builtAreaM2: null,
  ageYears: null,
  saleCondition: null,
  bedrooms: null,
  district: null,
  balcony: null,
  parking: null,
  petsAllowed: null,
  furnished: null,
  address: null,
};

export function correctSaleFacts(
  listing: SaleListing,
  facts: SaleFacts,
): SaleListing {
  const providedByRenter = saleFactKeySchema.options.filter(
    (key) =>
      listing.providedByRenter.includes(key) ||
      JSON.stringify(listing.facts[key]) !== JSON.stringify(facts[key]),
  );
  return { ...listing, facts, providedByRenter };
}

export function typedSaleListing(facts: SaleFacts): SaleListing {
  return correctSaleFacts(
    {
      facts: nothingStatedForSale,
      providedByRenter: [],
      source: { kind: "manual", permission: "none", url: null },
    },
    facts,
  );
}
