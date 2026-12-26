import "server-only";
import { verifyAssistantToken } from "@/server/auth/assistant-token";
import { admitAssistant } from "./assistants";
import { assistantConfig } from "./config";
import { findTokenOwner } from "./data";

export type Access =
  | { status: "allowed"; ownerId: string; clientId?: string }
  | { status: "invalid" }
  | { status: "disconnected" };

export function bearerToken(authorization: string | null): string | undefined {
  return authorization?.match(/^Bearer (\S+)$/i)?.[1];
}

export async function findAccess(
  authorization: string | null,
): Promise<Access> {
  const token = bearerToken(authorization);
  if (!token) return { status: "invalid" };
  if (token.startsWith("encaja_")) {
    const ownerId = await findTokenOwner(authorization);
    return ownerId ? { status: "allowed", ownerId } : { status: "invalid" };
  }
  const identity = await verifyAssistantToken(token, assistantConfig().address);
  if (!identity) return { status: "invalid" };
  const admission = await admitAssistant(identity.userId, identity.clientId);
  if (admission === "deleted") return { status: "invalid" };
  if (admission === "disconnected") return { status: "disconnected" };
  return {
    status: "allowed",
    ownerId: identity.userId,
    clientId: identity.clientId,
  };
}
