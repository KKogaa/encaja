"use server";

import { deleteSignInAccount, requireUser } from "@/server/auth";
import { deleteAccountData } from "./data";

export async function deleteAccountAction(): Promise<void> {
  const user = await requireUser();
  // Rows first: if Clerk fails, the renter is still signed in and can retry.
  await deleteAccountData(user.id);
  await deleteSignInAccount(user.id);
}
