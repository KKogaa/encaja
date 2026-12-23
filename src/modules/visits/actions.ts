"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth";
import { saveOwnVisit } from "./data";
import { visitAnswerSchema } from "./schema";

export async function saveVisitAction(input: unknown): Promise<void> {
  const user = await requireUser();
  const outcome = await saveOwnVisit(user.id, visitAnswerSchema.parse(input));
  if (outcome === "missing") notFound();
  revalidatePath("/opciones");
}
