"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { listDistricts } from "@/modules/districts/data";
import { latestExchangeRate } from "@/modules/exchange-rate/data";
import { saveSearch } from "@/modules/needs/data";
import { needsSchema } from "@/modules/needs/schema";
import { getActiveSharedListings } from "@/modules/shared-listings/data";
import { requireUser } from "@/server/auth";
import type { AdjustReading } from "./adjust-request";
import { explainShortlist } from "./explain-shortlist";
import { openOwnShortlist, type Opening } from "./own-shortlist";
import { selectSharedHomes, type SharedSelection } from "./rank-listings";
import { readRequest } from "./read-request";
import type { Importance } from "./schema";
import { sharedHome } from "./shared-home";

export async function readAdjustmentAction(
  input: unknown,
): Promise<AdjustReading> {
  return readRequest(input);
}

export async function explainShortlistAction(
  input: unknown,
): Promise<Importance[]> {
  return explainShortlist(input);
}

/** Public: a signed-out visitor's needs are used to rank and then dropped. */
export async function selectSharedAction(
  input: unknown,
): Promise<SharedSelection & { extractoUnavailable: boolean }> {
  const needs = needsSchema.safeParse(input);
  // A thrown ZodError is logged and can quote what was sent.
  if (!needs.success) throw new Error("The needs are not valid");
  const [shared, districts, rate] = await Promise.all([
    getActiveSharedListings({ use: "free" }),
    listDistricts(),
    latestExchangeRate(),
  ]);
  const chosen = new Set(needs.data.districts.slugs);
  const covered = districts.filter(({ slug }) => chosen.has(slug));
  const selection = selectSharedHomes({
    // Each home is checked against this list, so its length can't be the caller's.
    needs: {
      ...needs.data,
      districts: {
        ...needs.data.districts,
        slugs: covered.map(({ slug }) => slug),
      },
    },
    listings: shared.listings.map(sharedHome),
    districts,
    rate,
  });
  return { ...selection, extractoUnavailable: shared.extractoUnavailable };
}

const openSchema = z.strictObject({ pay: z.boolean() });

export async function openShortlistAction(
  input: unknown,
): Promise<Opening["status"]> {
  const user = await requireUser();
  const { status } = await openOwnShortlist(
    user.id,
    openSchema.parse(input).pay,
  );
  revalidatePath("/opciones");
  return status;
}

export async function adjustShortlistAction(input: unknown): Promise<void> {
  const user = await requireUser();
  await saveSearch(user.id, needsSchema.parse(input));
  try {
    await openOwnShortlist(user.id, false);
  } catch (error) {
    console.error("The adjusted shortlist was not opened", error);
  }
  revalidatePath("/necesidades");
  revalidatePath("/opciones");
}
