"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth";
import { correctOwnListing, saveListings } from "./data";
import { readPastedText } from "./read-pasted-text";
import type { PastedReading } from "./reading";
import { correctionSchema, listingsSchema } from "./schema";

export async function readListingAction(
  input: unknown,
): Promise<PastedReading> {
  return readPastedText(input);
}

export async function saveListingsAction(input: unknown): Promise<void> {
  const user = await requireUser();
  await saveListings(user.id, listingsSchema.parse(input));
  revalidatePath("/avisos");
}

export async function correctListingAction(input: unknown): Promise<void> {
  const user = await requireUser();
  const correction = correctionSchema.parse(input);
  if (!(await correctOwnListing(user.id, correction))) notFound();
  revalidatePath("/avisos");
}
