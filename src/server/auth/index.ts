import "server-only";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { isClerkConfigured } from "./config";

export type User = { id: string };

export class UnauthenticatedError extends Error {
  constructor() {
    super("Authentication required");
    this.name = "UnauthenticatedError";
  }
}

async function currentUserId(): Promise<string | null> {
  if (isClerkConfigured()) return (await auth()).userId;
  if (process.env.NODE_ENV === "development")
    return process.env.AUTH_DEV_USER_ID || null;
  return null;
}

export async function optionalUser(): Promise<User | null> {
  const id = await currentUserId();
  return id ? { id } : null;
}

export async function requireUser(): Promise<User> {
  const user = await optionalUser();
  if (!user) throw new UnauthenticatedError();
  return user;
}

export async function hasVerifiedEmail(id: string): Promise<boolean> {
  if (!isClerkConfigured()) return true;
  const client = await clerkClient();
  const { emailAddresses } = await client.users.getUser(id);
  return emailAddresses.some(
    ({ verification }) => verification?.status === "verified",
  );
}

/** Removes the sign-in account. Without Clerk there is none to remove. */
export async function deleteSignInAccount(id: string): Promise<void> {
  if (!isClerkConfigured()) return;
  const client = await clerkClient();
  await client.users.deleteUser(id);
}
