import "server-only";
import { z } from "zod";
import type { ResultKind } from "./schema";

const environment = z.object({
  CREDITS_STARTING: z
    .string()
    .regex(/^\d{1,4}$/)
    .catch("3")
    .transform(Number),
});

const assistantLists = 10;

const refinements: Record<ResultKind, number> = {
  shortlist: 3,
  assistant_shortlist: assistantLists - 1,
  comparison: 0,
  alert: 0,
};

export function creditsConfig() {
  return {
    starting: environment.parse(process.env).CREDITS_STARTING,
    refinements,
    assistantLists,
    reservationMs: 60_000,
  };
}
