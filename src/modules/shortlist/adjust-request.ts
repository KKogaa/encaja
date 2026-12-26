import { z } from "zod";
import {
  askedKindSchema,
  currencySchema,
  prioritySchema,
} from "@/modules/needs/schema";
import { needKeySchema } from "./schema";

export const adjustRequestSchema = z.object({
  homeKind: askedKindSchema.nullable(),
  changes: z.array(
    z.object({
      need: needKeySchema,
      action: z.enum(["lower", "higher", "set", "add", "remove"]),
      value: z.int().positive().nullable(),
      currency: currencySchema.nullable(),
      priority: prioritySchema.nullable(),
      districts: z.array(z.string()),
    }),
  ),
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
  stepShare: number;
};
