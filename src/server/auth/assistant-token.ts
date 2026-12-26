import "server-only";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import { clerkClient } from "@clerk/nextjs/server";
import { z } from "zod";
import { assistantTokenConfig } from "./config";

export type AssistantIdentity = { userId: string; clientId: string };

const publishableKeyPattern = /^pk_(?:test|live)_([A-Za-z0-9+/=]+)$/;
const tokenShapePattern =
  /^(?:oat_[A-Za-z0-9_-]+|[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/;

const verifiedTokenSchema = z.object({
  subject: z.string().startsWith("user_").min(6),
  clientId: z.string().trim().min(1),
  revoked: z.literal(false),
  expired: z.literal(false),
  aud: z.union([z.string(), z.array(z.string())]),
});

function hasValidShape(token: string): boolean {
  return (
    token.length > 0 &&
    token.length <= assistantTokenConfig.maxChars &&
    tokenShapePattern.test(token)
  );
}

function matchesAudience(aud: string | string[], address: string): boolean {
  return Array.isArray(aud) ? aud.includes(address) : aud === address;
}

function isRejectedTokenError(error: unknown): boolean {
  return (
    isClerkAPIResponseError(error) &&
    (error.status === 400 || error.status === 404)
  );
}

export function authorizationServer(): string {
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";
  const encoded = publishableKeyPattern.exec(key)?.[1];
  if (!encoded) throw new Error("Invalid NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY");
  const decoded = Buffer.from(encoded, "base64").toString("utf8");
  if (!decoded.endsWith("$"))
    throw new Error("Invalid NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY");
  const host = decoded.slice(0, -1);
  const parsed = z.url().safeParse(`https://${host}`);
  if (!parsed.success)
    throw new Error("Invalid NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY");
  const url = new URL(parsed.data);
  if (
    url.pathname !== "/" ||
    url.search !== "" ||
    url.hash !== "" ||
    url.username !== "" ||
    url.password !== ""
  ) {
    throw new Error("Invalid NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY");
  }
  return url.origin;
}

export async function verifyAssistantToken(
  token: string,
  address: string,
): Promise<AssistantIdentity | undefined> {
  if (!hasValidShape(token)) return undefined;
  let verified: unknown;
  try {
    const client = await clerkClient();
    verified = await client.idPOAuthAccessToken.verify(token);
  } catch (error) {
    if (isRejectedTokenError(error)) return undefined;
    throw error;
  }
  const parsed = verifiedTokenSchema.safeParse(verified);
  if (!parsed.success) return undefined;
  if (!matchesAudience(parsed.data.aud, address)) return undefined;
  return { userId: parsed.data.subject, clientId: parsed.data.clientId };
}
