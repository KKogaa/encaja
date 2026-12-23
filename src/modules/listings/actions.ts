"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { saveListings } from "./data";
import { readPastedText } from "./read-pasted-text";
import type { PastedReading } from "./reading";
import { listingsSchema } from "./schema";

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
