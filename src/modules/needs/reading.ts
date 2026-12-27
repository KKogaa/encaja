import { z } from "zod";
import {
  askedKindSchema,
  currencySchema,
  prioritySchema,
  type Needs,
} from "./schema";

export function describeRequestSchema(maxTextLength: number) {
  return z.strictObject({
    text: z.string().trim().min(1).max(maxTextLength),
    /** The one clarifying question already asked, with the renter's answer. */
    followUp: z
      .strictObject({
        question: z.string().max(maxTextLength),
        answer: z.string().trim().min(1).max(maxTextLength),
      })
      .optional(),
  });
}

const feature = z.object({ priority: prioritySchema }).nullable();
const minimum = z
  .object({ min: z.int().positive(), priority: prioritySchema })
  .nullable();

/** What the model returns; null means the renter did not state it. */
export const answerSchema = z.object({
  question: z.string().nullable(),
  homeKind: askedKindSchema.nullable(),
  budget: z
    .object({
      maxMonthly: z.int().positive(),
      currency: currencySchema,
      priority: prioritySchema,
    })
    .nullable(),
  districts: z
    .object({ names: z.array(z.string()), priority: prioritySchema })
    .nullable(),
  bedrooms: minimum,
  areaM2: minimum,
  balcony: feature,
  parking: feature,
  petsAllowed: feature,
  furnished: feature,
  otherRequirements: z.array(z.string()),
});

export type DescribeRequest = z.infer<ReturnType<typeof describeRequestSchema>>;
export type Answer = z.infer<typeof answerSchema>;

export type ReadNeeds = {
  status: "read";
  draft: Partial<Needs>;
  uncovered: string[];
  ignored: string[];
};

export type Reading =
  | ReadNeeds
  | { status: "question"; question: string; partial: ReadNeeds }
  | { status: "failed" };
