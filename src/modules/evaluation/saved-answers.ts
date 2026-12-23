import { z } from "zod";

export const savedAnswersSchema = z.object({
  origin: z.string().min(1),
  listings: z.record(z.string(), z.unknown()),
  requests: z.record(z.string(), z.array(z.unknown()).min(1)),
  explanations: z.record(z.string(), z.unknown()),
});

export type SavedAnswers = z.infer<typeof savedAnswersSchema>;
