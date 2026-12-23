import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { deliverResult, type Delivery } from "@/modules/credits/data";
import { listDistricts } from "@/modules/districts/data";
import { latestExchangeRate } from "@/modules/exchange-rate/data";
import { getOwnListings } from "@/modules/listings/data";
import { getOwnNeeds } from "@/modules/needs/data";
import {
  compareHomes,
  comparisonRequest,
  type ComparedHomes,
} from "./compare-homes";
import { compareLimits } from "./compare-rows";

const requestSchema = z.strictObject({
  ids: z
    .array(z.string().min(1).max(40))
    .min(compareLimits.min)
    .max(compareLimits.max)
    .refine((ids) => new Set(ids).size === ids.length),
  pay: z.boolean(),
});

async function compareOwn(
  ownerId: string,
  ids: string[],
): Promise<ComparedHomes | null> {
  const [stored, listings, districts, rate] = await Promise.all([
    getOwnNeeds(ownerId),
    getOwnListings(ownerId),
    listDistricts(),
    latestExchangeRate(),
  ]);
  if (stored.status !== "saved") return null;
  const { needs } = stored;
  const compared = compareHomes({ needs, listings, districts, rate }, ids);
  if (compared.homes.length !== ids.length) notFound();
  return compared;
}

export async function openOwnComparison(
  ownerId: string,
  input: unknown,
): Promise<Delivery<ComparedHomes>> {
  const { ids, pay } = requestSchema.parse(input);
  return deliverResult(
    ownerId,
    { kind: "comparison", request: comparisonRequest(ids), pay },
    () => compareOwn(ownerId, ids),
  );
}
