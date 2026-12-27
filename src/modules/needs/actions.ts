"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { saveSearch } from "./data";
import { searchNeedsSchema } from "./schema";

export async function saveNeedsAction(input: unknown): Promise<void> {
  const user = await requireUser();
  await saveSearch(user.id, searchNeedsSchema.parse(input));
  revalidatePath("/");
  revalidatePath("/necesidades");
  revalidatePath("/opciones");
}
