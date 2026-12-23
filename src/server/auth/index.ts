import "server-only";
import { auth } from "@clerk/nextjs/server";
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

export async function requireUser(): Promise<User> {
  const id = await currentUserId();
  if (!id) throw new UnauthenticatedError();
  return { id };
}
