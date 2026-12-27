import { z } from "zod";
import { byFeature } from "./labels";
import {
  askedKindSchema,
  currencySchema,
  operationSchema,
  prioritySchema,
  type Needs,
  type Operation,
  type draftNeedsSchema,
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
export const budgetPeriodSchema = z.enum(["month", "total"]);

const minimum = z
  .object({ min: z.int().positive(), priority: prioritySchema })
  .nullable();

/** What the model returns; null means the renter did not state it. */
export const answerSchema = z.object({
  question: z.string().nullable(),
  operation: operationSchema.nullable(),
  homeKind: askedKindSchema.nullable(),
  budget: z
    .object({
      maxMonthly: z.int().positive(),
      currency: currencySchema,
      priority: prioritySchema,
      period: budgetPeriodSchema.nullable(),
    })
    .nullable(),
  districts: z
    .object({ names: z.array(z.string()), priority: prioritySchema })
    .nullable(),
  bedrooms: minimum,
  areaM2: minimum,
  ...byFeature(() => feature),
  otherRequirements: z.array(z.string()),
});

export type DescribeRequest = z.infer<ReturnType<typeof describeRequestSchema>>;
export type Answer = z.infer<typeof answerSchema>;

export type BudgetPeriod = z.infer<typeof budgetPeriodSchema>;

export type DraftNeeds = z.infer<typeof draftNeedsSchema>;

export type ReadNeeds = {
  status: "read";
  draft: Partial<Needs>;
  operation?: Operation;
  period?: BudgetPeriod;
  uncovered: string[];
  ignored: string[];
};

export type Reading =
  | ReadNeeds
  | { status: "question"; question: string; partial: ReadNeeds }
  | { status: "failed" };
