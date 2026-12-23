"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Delivery } from "@/modules/credits/data";
import { saveSearch } from "@/modules/needs/data";
import { needsSchema } from "@/modules/needs/schema";
import { requireUser } from "@/server/auth";
import type { AdjustReading } from "./adjust-request";
import { explainShortlist } from "./explain-shortlist";
import { openOwnShortlist } from "./own-shortlist";
import { readRequest } from "./read-request";
import type { Importance } from "./schema";

export async function readAdjustmentAction(
  input: unknown,
): Promise<AdjustReading> {
  return readRequest(input);
}

export async function explainShortlistAction(
  input: unknown,
): Promise<Importance[]> {
  return explainShortlist(input);
}

const openSchema = z.strictObject({ pay: z.boolean() });

export async function openShortlistAction(
  input: unknown,
): Promise<Delivery<unknown>["status"]> {
  const user = await requireUser();
  const { status } = await openOwnShortlist(
    user.id,
    openSchema.parse(input).pay,
  );
  revalidatePath("/opciones");
  return status;
}

export async function adjustShortlistAction(input: unknown): Promise<void> {
  const user = await requireUser();
  await saveSearch(user.id, needsSchema.parse(input));
  try {
    await openOwnShortlist(user.id, false);
  } catch (error) {
    console.error("The adjusted shortlist was not opened", error);
  }
  revalidatePath("/necesidades");
  revalidatePath("/opciones");
}
