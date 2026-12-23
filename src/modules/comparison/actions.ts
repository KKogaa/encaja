"use server";

import { revalidatePath } from "next/cache";
import type { Delivery } from "@/modules/credits/data";
import { requireUser } from "@/server/auth";
import type { ComparedHomes } from "./compare-homes";
import { openOwnComparison } from "./own-comparison";

export async function compareAction(
  input: unknown,
): Promise<Delivery<ComparedHomes>> {
  const user = await requireUser();
  const delivery = await openOwnComparison(user.id, input);
  revalidatePath("/comparar");
  return delivery;
}
