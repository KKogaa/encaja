import "server-only";
import { z } from "zod";

const count = z.coerce.number().int().positive();

const environment = z.object({
  BCRP_RATE_URL: z
    .url()
    .default(
      "https://estadisticas.bcrp.gob.pe/estadisticas/series/api/PD04640PD/json",
    ),
  BCRP_TIMEOUT_MS: count.catch(5_000),
  BCRP_REVALIDATE_SECONDS: count.catch(3_600),
});

export function exchangeRateConfig() {
  const set = Object.entries(process.env).filter(([, value]) => value);
  const env = environment.parse(Object.fromEntries(set));
  return {
    url: env.BCRP_RATE_URL,
    timeoutMs: env.BCRP_TIMEOUT_MS,
    revalidateSeconds: env.BCRP_REVALIDATE_SECONDS,
  };
}
