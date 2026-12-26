"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth";
import { allowAssistant, disconnectAssistant } from "./assistants";
import { assistantConfig } from "./config";
import { assistantIdSchema, dailyLimitSchema } from "./schema";
import { setDailyLimit } from "./spending";

export async function disconnectAssistantAction(id: unknown): Promise<void> {
  const user = await requireUser();
  const assistantId = assistantIdSchema.parse(id);
  if (!(await disconnectAssistant(user.id, assistantId))) notFound();
  revalidatePath("/cuenta");
}

export async function allowAssistantAction(id: unknown): Promise<void> {
  const user = await requireUser();
  if (!assistantConfig().enabled) notFound();
  const assistantId = assistantIdSchema.parse(id);
  if (!(await allowAssistant(user.id, assistantId))) notFound();
  revalidatePath("/cuenta");
}

export async function setDailyLimitAction(input: unknown): Promise<void> {
  const user = await requireUser();
  await setDailyLimit(user.id, dailyLimitSchema.parse(input));
  revalidatePath("/cuenta");
}
