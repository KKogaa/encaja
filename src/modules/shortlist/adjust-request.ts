import { z } from "zod";
import {
  currencySchema,
  needsSchema,
  prioritySchema,
} from "@/modules/needs/schema";

/** What the model reads in a follow-up; code decides what it does to the needs. */
export const adjustRequestSchema = z.object({
  changes: z.array(
    z.object({
      need: needsSchema.keyof(),
      action: z.enum(["lower", "higher", "set", "add", "remove"]),
      value: z.int().positive().nullable(),
      currency: currencySchema.nullable(),
      priority: prioritySchema.nullable(),
      districts: z.array(z.string()),
    }),
  ),
  /** Places the renter wants to be close to. */
  near: z.array(z.string()),
  other: z.array(z.string()),
});

export type AdjustRequest = z.infer<typeof adjustRequestSchema>;
export type NeedChange = AdjustRequest["changes"][number];
export type AdjustReading =
  { status: "read"; request: AdjustRequest } | { status: "failed" };
export type Adjuster = {
  read: (input: { text: string }) => Promise<AdjustReading>;
  maxTextLength: number;
};
