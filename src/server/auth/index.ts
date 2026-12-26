import "server-only";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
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

// A session outlives its deleted user for about a minute.
function isUserGone(error: unknown): boolean {
  return isClerkAPIResponseError(error) && error.status === 404;
}

async function verifiedEmails(userId: string): Promise<string[]> {
  const client = await clerkClient();
  try {
    const { emailAddresses, primaryEmailAddressId } =
      await client.users.getUser(userId);
    const verified = emailAddresses.filter(
      ({ verification }) => verification?.status === "verified",
    );
    const primary = verified.filter(({ id }) => id === primaryEmailAddressId);
    return [...primary, ...verified].map(({ emailAddress }) => emailAddress);
  } catch (error) {
    if (isUserGone(error)) return [];
    throw error;
  }
}

export async function hasVerifiedEmail(id: string): Promise<boolean> {
  if (!isClerkConfigured()) return true;
  return (await verifiedEmails(id)).length > 0;
}

export async function verifiedEmail(id: string): Promise<string | undefined> {
  if (!isClerkConfigured()) return undefined;
  const [email] = await verifiedEmails(id);
  return email;
}

/** Removes the sign-in account. Without Clerk there is none to remove. */
export async function deleteSignInAccount(id: string): Promise<void> {
  if (!isClerkConfigured()) return;
  const client = await clerkClient();
  try {
    await client.users.deleteUser(id);
  } catch (error) {
    if (!isUserGone(error)) throw error;
  }
}
