import { z } from "zod";
import { byFeature } from "@/modules/needs/labels";
import { saleFactsSchema } from "./sale-facts";
import type { SaleListing } from "./sale-listing";
import { factsSchema, type Listing } from "./schema";

export function pastedTextSchema(maxLength: number) {
  return z.string().trim().min(1).max(maxLength);
}

const { shape } = factsSchema;
const sale = saleFactsSchema.shape;

export const answerSchema = z.object({
  offer: z.enum(["rental", "sale", "both", "unclear", "other"]),
  homeKind: shape.homeKind.unwrap(),
  ...factsSchema.pick({
    rent: true,
    maintenance: true,
    areaM2: true,
    bedrooms: true,
    district: true,
  }).shape,
  ...byFeature((feature) => shape[feature].unwrap()),
  salePrice: sale.salePrice,
  unlabeledPrice: sale.salePrice,
  propertyType: sale.propertyType.unwrap(),
  totalAreaM2: sale.areaM2,
  builtAreaM2: sale.builtAreaM2,
  ageYears: sale.ageYears,
  saleCondition: sale.saleCondition,
});

export type Answer = z.infer<typeof answerSchema>;

export type Rejection = "link_only" | "not_a_rental" | "no_facts";

export type Question = {
  status: "choose";
  reason: "both" | "unclear";
  rental: Listing;
  sale: SaleListing;
};

export type Found =
  | { status: "read"; listing: Listing }
  | { status: "read_sale"; listing: SaleListing }
  | Question;

export type PastedReading =
  Found | { status: "rejected"; reason: Rejection } | { status: "failed" };
