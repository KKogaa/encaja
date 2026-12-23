import "server-only";
import { getDb } from "@/server/db";
import { fetchPublishedRate } from "./bcrp";
import type { ExchangeRate } from "./schema";

async function storeRate({ date, solesPerDollar }: ExchangeRate) {
  const day = new Date(date);
  await getDb().exchangeRate.upsert({
    where: { date: day },
    create: { date: day, solesPerDollar },
    update: { solesPerDollar },
  });
}

async function latestStoredRate(): Promise<ExchangeRate | null> {
  const row = await getDb().exchangeRate.findFirst({
    orderBy: { date: "desc" },
  });
  return (
    row && {
      date: row.date.toISOString().slice(0, 10),
      solesPerDollar: row.solesPerDollar.toNumber(),
    }
  );
}

export async function latestExchangeRate(): Promise<ExchangeRate | null> {
  try {
    const published = await fetchPublishedRate();
    await storeRate(published);
    return published;
  } catch (error) {
    console.warn("Using the stored exchange rate", error);
    return latestStoredRate();
  }
}
