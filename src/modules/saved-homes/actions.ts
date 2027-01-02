"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { moveSavedHomes, removeHome, saveHome, undoRemoveHome } from "./data";
import { readLiveSavedHomes } from "./live-homes";
import {
  browserHomesInputSchema,
  browserHomesSchema,
  saveHomeInputSchema,
  undoRemoveInputSchema,
  type BrowserHome,
  type MoveHomesResult,
  type RemoveHomeResult,
  type SavedHomeView,
  type SaveHomeResult,
  type UndoRemoveInput,
  type UndoRemoveResult,
} from "./schema";

export async function readSavedHomesAction(
  input: BrowserHome[],
): Promise<SavedHomeView[]> {
  const homes = browserHomesSchema.parse(input);
  return readLiveSavedHomes(
    homes.map(({ id, kind, district, price, savedAt }) => ({
      homeId: id,
      kind,
      district,
      savedAt: new Date(savedAt),
      priceAmount: price?.amount,
      priceCurrency: price?.currency,
    })),
  );
}

export async function moveSavedHomesAction(
  input: UndoRemoveInput[],
): Promise<MoveHomesResult> {
  const user = await requireUser();
  const homes = browserHomesInputSchema.parse(input);
  const result = await moveSavedHomes(user.id, homes);
  if (result.handledIds.length > 0) revalidatePath("/guardados");
  return result;
}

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

export async function undoRemoveAction(
  input: UndoRemoveInput,
): Promise<UndoRemoveResult> {
  const user = await requireUser();
  const parsed = undoRemoveInputSchema.parse(input);
  const result = await undoRemoveHome(user.id, parsed);
  if (result === "saved") revalidatePath("/guardados");
  return result;
}
