"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth";
import { correctOwnListing, saveListings } from "./data";
import { readPastedText } from "./read-pasted-text";
import type { PastedReading } from "./reading";
import { correctionSchema, listingsToSaveSchema } from "./schema";

export async function readListingAction(
  input: unknown,
): Promise<PastedReading> {
  return readPastedText(input);
}

export async function saveListingsAction(input: unknown): Promise<void> {
  const user = await requireUser();
  await saveListings(user.id, listingsToSaveSchema.parse(input));
  revalidatePath("/avisos");
  revalidatePath("/opciones");
}

export async function correctListingAction(input: unknown): Promise<boolean> {
  const user = await requireUser();
  const correction = correctionSchema.parse(input);
  const outcome = await correctOwnListing(user.id, correction);
  if (outcome === "missing") notFound();
  revalidatePath("/avisos");
  revalidatePath("/opciones");
  return outcome === "saved";
}
