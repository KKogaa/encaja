import "server-only";
import { z } from "zod";
import { fakeProvider } from "./fake";
import { mercadoPagoProvider } from "./mercado-pago";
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

const credential = z.string().trim().regex(/^\S+$/);

const mercadoPagoEnvironment = z.object({
  PAYMENT_PROVIDER: z.literal("mercadopago"),
  MERCADOPAGO_ACCESS_TOKEN: credential,
  MERCADOPAGO_WEBHOOK_SECRET: credential,
  MERCADOPAGO_TIMEOUT_MS: z
    .string()
    .min(1)
    .pipe(z.coerce.number<string>().int().min(1_000).max(15_000))
    .catch(8_000),
  MERCADOPAGO_RETRY_DELAY_MS: z
    .string()
    .min(1)
    .pipe(z.coerce.number<string>().int().min(0).max(5_000))
    .catch(2_000),
});

function acceptsTestOrders(): boolean {
  return (
    process.env.NODE_ENV !== "production" ||
    process.env.VERCEL_ENV === "preview"
  );
}

function configuredMercadoPago(): PaymentProvider | undefined {
  const { data } = mercadoPagoEnvironment.safeParse(process.env);
  return (
    data &&
    mercadoPagoProvider({
      accessToken: data.MERCADOPAGO_ACCESS_TOKEN,
      webhookSecret: data.MERCADOPAGO_WEBHOOK_SECRET,
      acceptsTestOrders: acceptsTestOrders(),
      timeoutMs: data.MERCADOPAGO_TIMEOUT_MS,
      retryDelayMs: data.MERCADOPAGO_RETRY_DELAY_MS,
    })
  );
}

export function paymentProvider(): PaymentProvider | undefined {
  const secret = fakePaymentSecret();
  return secret ? fakeProvider(secret) : configuredMercadoPago();
}
