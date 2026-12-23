"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth";
import { alertsConfig } from "./config";
import { setAlertLimit, turnOffAlerts } from "./data";
import { alertLimitSchema } from "./schema";

export async function setAlertLimitAction(input: unknown): Promise<void> {
  const user = await requireUser();
  if (!alertsConfig().enabled) notFound();
  await setAlertLimit(user.id, alertLimitSchema.parse(input));
  revalidatePath("/alertas");
}

export async function turnOffAlertsAction(): Promise<void> {
  const user = await requireUser();
  await turnOffAlerts(user.id);
  revalidatePath("/alertas");
}
