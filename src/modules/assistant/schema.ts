import { z } from "zod";

export const dailyLimitSchema = z.literal([0, 1, 2, 3, 5, 10]);
export type DailyLimit = z.infer<typeof dailyLimitSchema>;

export const operationIdSchema = z.string().trim().min(1).max(100);
export const operationChoiceSchema = z.enum(["alquiler", "compra"]);
export type OperationChoice = z.infer<typeof operationChoiceSchema>;

export const assistantIdSchema = z.string().trim().min(1).max(100);
