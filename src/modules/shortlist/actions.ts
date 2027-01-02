"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { saveSearch } from "@/modules/needs/data";
import { saleListingSchema } from "@/modules/listings/sale-listing";
import { needsSchema, purchaseNeedsSchema } from "@/modules/needs/schema";
import { requireUser } from "@/server/auth";
import type { AdjustReading } from "./adjust-request";
import { explainShortlist } from "./explain-shortlist";
import { matchConfig } from "./match-config";
import { rankSalesFor, type SalesSelection } from "./own-sales";
import { openOwnShortlist, type Opening } from "./own-shortlist";
import type { SharedSelection } from "./rank-listings";
import { readRequest } from "./read-request";
import { maxListed, type Importance } from "./schema";
import { selectShared } from "./select-shared";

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
  const { homes, leftOut, extractoUnavailable } = await selectShared(
    needs.data,
  );
  return { homes, leftOut, extractoUnavailable };
}

const browserSalesSchema = z
  .array(saleListingSchema)
  .max(matchConfig.maxBrowserSales);

export async function selectSalesAction(
  input: unknown,
  pasted: unknown = [],
): Promise<SalesSelection> {
  const needs = purchaseNeedsSchema.safeParse(input);
  const own = browserSalesSchema.safeParse(pasted);
  // A thrown ZodError is logged and can quote what was sent.
  if (!needs.success) throw new Error("The needs are not valid");
  if (!own.success) throw new Error("The listings are not valid");
  return rankSalesFor(
    needs.data,
    "free",
    own.data.map((listing, position) => ({
      ...listing,
      id: `browser-${position}`,
    })),
    maxListed,
  );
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
