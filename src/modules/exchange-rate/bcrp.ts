import "server-only";
import { z } from "zod";
import { exchangeRateConfig } from "./config";
import { exchangeRateSchema, type ExchangeRate } from "./schema";

const months = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Oct",
  "Nov",
  "Dic",
];

const dateSchema = z
  .templateLiteral([
    z.string().regex(/\d{2}/),
    ".",
    z.enum(months),
    ".",
    z.string().regex(/\d{2}/),
  ])
  .transform((name) => {
    const [day, month = "", year] = name.split(".");
    const monthNumber = String(months.indexOf(month) + 1).padStart(2, "0");
    return `20${year}-${monthNumber}-${day}`;
  });

const seriesSchema = z.object({
  periods: z.array(
    z.object({
      name: dateSchema,
      values: z.tuple([
        z.union([z.literal("n.d."), z.coerce.number().positive()]),
      ]),
    }),
  ),
});

function withoutServerNotices(body: string) {
  const [json = ""] = body.split("<", 1);
  return json;
}

export async function fetchPublishedRate(): Promise<ExchangeRate> {
  const { url, timeoutMs, revalidateSeconds } = exchangeRateConfig();
  const response = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    next: { revalidate: revalidateSeconds },
  });
  if (!response.ok) throw new Error(`BCRP returned ${response.status}`);
  const { periods } = seriesSchema.parse(
    JSON.parse(withoutServerNotices(await response.text())),
  );
  const latest = periods.findLast(({ values: [value] }) => value !== "n.d.");
  return exchangeRateSchema.parse({
    date: latest?.name,
    solesPerDollar: latest?.values[0],
  });
}
