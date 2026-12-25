"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { saveSearch } from "./data";
import { readDescription } from "./read-description";
import type { Reading } from "./reading";
import { needsSchema } from "./schema";

/** Public, like the form: it reads and writes no user data. */
export async function describeNeedsAction(input: unknown): Promise<Reading> {
  return readDescription(input);
}

export async function saveNeedsAction(input: unknown): Promise<void> {
  const user = await requireUser();
  await saveSearch(user.id, needsSchema.parse(input));
  revalidatePath("/");
  revalidatePath("/necesidades");
  revalidatePath("/opciones");
}
