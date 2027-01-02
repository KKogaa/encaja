import "server-only";
import { z } from "zod";
import { listingLink } from "@/modules/listings/links";
import { currencySchema } from "@/modules/needs/schema";
import { extractoConfig, photoRules } from "./config";
import { loggableKind, readView } from "./read-view";

const advertRow = z.object({
  code: z.string().min(1),
  site: z.hostname(),
  url: z.string(),
  price_amount: z.number().positive().nullable().catch(null),
  price_currency: currencySchema.nullable().catch(null),
});

export type HomeAdvert = {
  code: string;
  site: string;
  url: string;
  price: { amount: number; currency: "PEN" | "USD" | null } | null;
};

function toAdvert(row: unknown): HomeAdvert[] {
  const { success, data } = advertRow.safeParse(row);
  const url = success ? listingLink(data.url) : null;
  if (!success || !url) return [];
  const { code, site, price_amount: amount, price_currency: currency } = data;
  return [{ code, site, url, price: amount ? { amount, currency } : null }];
}

export async function readHomeAdverts(codes: string[]): Promise<HomeAdvert[]> {
  if (!codes.length) return [];
  try {
    const config = extractoConfig();
    if (!config) return [];
    const rows = await readView(
      { ...config, timeoutMs: photoRules.viewTimeMs },
      {
        sql: "SELECT code, site, url, price_amount, price_currency FROM encaja_home_adverts_v1 WHERE code IN (SELECT value FROM json_each(?)) ORDER BY code, site, url",
        args: [JSON.stringify(codes)],
      },
    );
    return rows.flatMap(toAdvert);
  } catch (error) {
    console.error(`Extracto home adverts unavailable: ${loggableKind(error)}`);
    return [];
  }
}
