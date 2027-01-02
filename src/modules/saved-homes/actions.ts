"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { removeHome, saveHome, undoRemoveHome } from "./data";
import {
  saveHomeInputSchema,
  undoRemoveInputSchema,
  type RemoveHomeResult,
  type SaveHomeResult,
  type UndoRemoveResult,
} from "./schema";

export async function saveHomeAction(input: {
  id: string;
}): Promise<SaveHomeResult> {
  const user = await requireUser();
  const { id } = saveHomeInputSchema.parse(input);
  const result = await saveHome(user.id, id);
  if (result === "saved") revalidatePath("/guardados");
  return result;
}

export async function removeHomeAction(input: {
  id: string;
}): Promise<RemoveHomeResult> {
  const user = await requireUser();
  const { id } = saveHomeInputSchema.parse(input);
  const result = await removeHome(user.id, id);
  revalidatePath("/guardados");
  return result;
}

export async function undoRemoveAction(input: {
  id: string;
  kind: "home" | "room";
  district: string | null;
  savedAt: string;
}): Promise<UndoRemoveResult> {
  const user = await requireUser();
  const parsed = undoRemoveInputSchema.parse(input);
  const result = await undoRemoveHome(user.id, parsed);
  if (result === "saved") revalidatePath("/guardados");
  return result;
}
