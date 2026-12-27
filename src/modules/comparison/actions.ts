"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { openOwnComparison, type Opening } from "./own-comparison";

export async function compareAction(input: unknown): Promise<Opening> {
  const user = await requireUser();
  const opening = await openOwnComparison(user.id, input);
  revalidatePath("/comparar");
  return opening;
}
