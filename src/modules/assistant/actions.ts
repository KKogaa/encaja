"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth";
import { assistantConfig } from "./config";
import { createToken, revokeToken } from "./data";
import type { NewToken } from "./schema";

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
