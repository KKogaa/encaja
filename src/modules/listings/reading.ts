import { z } from "zod";
import { factsSchema, type Listing } from "./schema";

export function pastedTextSchema(maxLength: number) {
  return z.string().trim().min(1).max(maxLength);
}

const { balcony, parking, petsAllowed, furnished, ...otherFacts } =
  factsSchema.shape;

export const answerSchema = z.object({
  offer: z.enum(["rental", "sale", "other"]),
  ...otherFacts,
  balcony: balcony.unwrap(),
  parking: parking.unwrap(),
  petsAllowed: petsAllowed.unwrap(),
  furnished: furnished.unwrap(),
});

export type Answer = z.infer<typeof answerSchema>;

export type Rejection = "link_only" | "sale" | "not_a_rental" | "no_facts";

export type PastedReading =
  | { status: "read"; listing: Listing }
  | { status: "rejected"; reason: Rejection }
  | { status: "failed" };
