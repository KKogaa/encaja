import "server-only";
import { z } from "zod";

const positiveInt = z.coerce.number().int().positive();

const environment = z.object({
  CHAT_LIMIT_PER_MINUTE: positiveInt.catch(6),
  CHAT_LIMIT_PER_DAY: positiveInt.catch(60),
  CHAT_LIMIT_ALL_PER_DAY: positiveInt.catch(1000),
});

export const chatLimits = {
  maxBodyBytes: 16_384,
  maxMessages: 20,
  maxIdLength: 64,
  maxQuestionLength: 200,
  keepAliveMs: 10_000,
  minuteSeconds: 60,
  daySeconds: 86_400,
} as const;

export function chatConfig() {
  const set = Object.entries(process.env).filter(([, value]) => value);
  const env = environment.parse(Object.fromEntries(set));
  return {
    ...chatLimits,
    perMinute: env.CHAT_LIMIT_PER_MINUTE,
    perDay: env.CHAT_LIMIT_PER_DAY,
    allPerDay: env.CHAT_LIMIT_ALL_PER_DAY,
  };
}
