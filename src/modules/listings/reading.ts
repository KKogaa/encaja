import { z } from "zod";
import { factsSchema, type Listing } from "./schema";

export function pastedTextSchema(maxLength: number) {
  return z.string().trim().min(1).max(maxLength);
}

export const answerSchema = z.object({
  offer: z.enum(["rental", "sale", "other"]),
  ...factsSchema.shape,
});

export type Answer = z.infer<typeof answerSchema>;

export type Rejection = "link_only" | "sale" | "not_a_rental" | "no_facts";

export type PastedReading =
  | { status: "read"; listing: Listing }
  | { status: "rejected"; reason: Rejection }
  | { status: "failed" };
