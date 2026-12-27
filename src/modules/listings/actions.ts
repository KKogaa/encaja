"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth";
import {
  correctOwnListing,
  correctOwnSaleListing,
  mergeOwnListing,
  saveListings,
  saveSaleListings,
} from "./data";
import { readPastedText } from "./read-pasted-text";
import type { PastedReading } from "./reading";
import { saleCorrectionSchema, saleListingsSchema } from "./sale-listing";
import { correctionSchema, listingsToSaveSchema, mergeSchema } from "./schema";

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

function answer(outcome: "saved" | "changed" | "missing"): boolean {
  if (outcome === "missing") notFound();
  revalidatePath("/avisos");
  revalidatePath("/opciones");
  return outcome === "saved";
}

export async function correctListingAction(input: unknown): Promise<boolean> {
  const user = await requireUser();
  const correction = correctionSchema.parse(input);
  return answer(await correctOwnListing(user.id, correction));
}

export async function mergeListingAction(input: unknown): Promise<boolean> {
  const user = await requireUser();
  return answer(await mergeOwnListing(user.id, mergeSchema.parse(input)));
}

export async function saveSaleListingsAction(input: unknown): Promise<void> {
  const user = await requireUser();
  await saveSaleListings(user.id, saleListingsSchema.parse(input));
  revalidatePath("/avisos");
  revalidatePath("/opciones");
}

export async function correctSaleListingAction(
  input: unknown,
): Promise<boolean> {
  const user = await requireUser();
  const correction = saleCorrectionSchema.parse(input);
  return answer(await correctOwnSaleListing(user.id, correction));
}
