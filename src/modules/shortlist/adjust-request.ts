import { z } from "zod";
import {
  askedKindSchema,
  currencySchema,
  operationSchema,
  prioritySchema,
  purchaseNeedFieldsSchema,
} from "@/modules/needs/schema";
import { needKeySchema } from "./schema";

export const adjustableNeedKeySchema = needKeySchema.exclude(["near"]);
export const purchaseNeedKeySchema = purchaseNeedFieldsSchema
  .omit({ operation: true, near: true, furnished: true })
  .keyof();

function changeSchema<T extends z.ZodType>(need: T) {
  return z.object({
    need,
    action: z.enum(["lower", "higher", "set", "add", "remove"]),
    value: z.int().positive().nullable(),
    currency: currencySchema.nullable(),
    priority: prioritySchema.nullable(),
    districts: z.array(z.string()),
  });
}

export const adjustRequestSchema = z.object({
  homeKind: askedKindSchema.nullable(),
  changes: z.array(changeSchema(adjustableNeedKeySchema)),
  near: z.array(z.string()),
  other: z.array(z.string()),
});

export const purchaseAdjustRequestSchema = z.object({
  operation: operationSchema.nullable(),
  budgetPeriod: z.enum(["month", "total"]).nullable(),
  changes: z.array(changeSchema(purchaseNeedKeySchema)),
  near: z.array(z.string()),
  other: z.array(z.string()),
});

export type AdjustRequest = z.infer<typeof adjustRequestSchema>;
export type NeedChange = AdjustRequest["changes"][number];
export type PurchaseAdjustRequest = z.infer<typeof purchaseAdjustRequestSchema>;
export type PurchaseNeedChange = PurchaseAdjustRequest["changes"][number];
export type AdjustReading =
  { status: "read"; request: AdjustRequest } | { status: "failed" };
export type Adjuster = {
  read: (input: { text: string }) => Promise<AdjustReading>;
  maxTextLength: number;
  stepShare: number;
};
