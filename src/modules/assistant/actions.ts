"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth";
import { assistantConfig } from "./config";
import { createToken, revokeToken } from "./data";
import { dailyLimitSchema, type NewToken } from "./schema";
import { setDailyLimit } from "./spending";

export async function connectAssistantAction(): Promise<NewToken> {
  const user = await requireUser();
  if (!assistantConfig().enabled) notFound();
  const created = await createToken(user.id);
  revalidatePath("/cuenta");
  return created;
}

export async function disconnectAssistantAction(): Promise<void> {
  const user = await requireUser();
  await revokeToken(user.id);
  revalidatePath("/cuenta");
}

export async function setDailyLimitAction(input: unknown): Promise<void> {
  const user = await requireUser();
  await setDailyLimit(user.id, dailyLimitSchema.parse(input));
  revalidatePath("/cuenta");
}
