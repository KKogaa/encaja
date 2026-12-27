import { z } from "zod";
import { byFeature } from "@/modules/needs/labels";
import { factsSchema, type Listing } from "./schema";

export function pastedTextSchema(maxLength: number) {
  return z.string().trim().min(1).max(maxLength);
}

const { shape } = factsSchema;

export const answerSchema = z.object({
  offer: z.enum(["rental", "sale", "other"]),
  homeKind: shape.homeKind.unwrap(),
  ...factsSchema.pick({
    rent: true,
    maintenance: true,
    areaM2: true,
    bedrooms: true,
    district: true,
  }).shape,
  ...byFeature((feature) => shape[feature].unwrap()),
});

export type Answer = z.infer<typeof answerSchema>;

export type Rejection = "link_only" | "sale" | "not_a_rental" | "no_facts";

export type PastedReading =
  | { status: "read"; listing: Listing }
  | { status: "rejected"; reason: Rejection }
  | { status: "failed" };
