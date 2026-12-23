import { z } from "zod";

export const exchangeRateSchema = z.object({
  date: z.iso.date(),
  solesPerDollar: z.number().positive(),
});

export type ExchangeRate = z.infer<typeof exchangeRateSchema>;
