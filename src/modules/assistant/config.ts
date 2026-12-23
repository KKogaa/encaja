import "server-only";
import type { DailyLimit } from "./schema";

const initialDailyLimit: DailyLimit = 1;

export function assistantConfig() {
  return {
    enabled: process.env.ASSISTANT_ACCESS === "on",
    tokenDays: 90,
    initialDailyLimit,
    savedHours: 24,
    repeatMinutes: 10,
  };
}
