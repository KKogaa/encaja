import { z } from "zod";

export const maxReasonLength = 200;

export const visitSchema = z.object({
  wouldVisit: z.boolean(),
  reason: z.string().trim().max(maxReasonLength),
});

export const visitAnswerSchema = visitSchema.extend({
  listingId: z.string().min(1).max(64),
});

export const visitsSchema = z.record(z.string(), visitSchema);

export type Visit = z.infer<typeof visitSchema>;
export type VisitAnswer = z.infer<typeof visitAnswerSchema>;
export type Visits = z.infer<typeof visitsSchema>;
