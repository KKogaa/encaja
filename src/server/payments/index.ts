import "server-only";
import { z } from "zod";
import { fakeProvider } from "./fake";
import type { PaymentProvider } from "./provider";

const fakeEnvironment = z.object({
  NODE_ENV: z.enum(["development", "test"]),
  PAYMENT_PROVIDER: z.literal("fake"),
  PAYMENT_NOTICE_SECRET: z.string().min(16),
});

export function fakePaymentSecret(): string | undefined {
  return fakeEnvironment.safeParse({
    ...process.env,
    NODE_ENV: process.env.NODE_ENV,
  }).data?.PAYMENT_NOTICE_SECRET;
}

export function paymentProvider(): PaymentProvider | undefined {
  const secret = fakePaymentSecret();
  return secret ? fakeProvider(secret) : undefined;
}
