import {
  bearerToken,
  findAccess,
  type Access,
} from "@/modules/assistant/access";
import { answerAssistant } from "@/modules/assistant/answer-assistant";
import { assistantConfig } from "@/modules/assistant/config";

export const dynamic = "force-dynamic";

const metadataPath = "/.well-known/oauth-protected-resource/api/mcp";

function unauthorizedHeader(
  address: string,
  scope: string,
  sentToken: boolean,
): string {
  const metadata = new URL(metadataPath, address).href;
  const base = `Bearer resource_metadata="${metadata}", scope="${scope}"`;
  return sentToken ? `${base}, error="invalid_token"` : base;
}

function errorSummary(error: unknown): string {
  if (!error || typeof error !== "object") return "unknown error";
  const name = "name" in error ? String(error.name) : "Error";
  const status = "status" in error ? String(error.status) : "unknown";
  return `${name} (status ${status})`;
}

export async function POST(request: Request) {
  const { enabled, address, scope, retryAfterSeconds } = assistantConfig();
  if (!enabled) return new Response(null, { status: 404 });
  const authorization = request.headers.get("authorization");
  let access: Access;
  try {
    access = await findAccess(authorization);
  } catch (error) {
    console.error(`Assistant sign-in check failed: ${errorSummary(error)}`);
    return new Response(null, {
      status: 503,
      headers: { "Retry-After": String(retryAfterSeconds) },
    });
  }
  if (access.status === "invalid") {
    const sentToken = bearerToken(authorization) !== undefined;
    return new Response(null, {
      status: 401,
      headers: {
        "WWW-Authenticate": unauthorizedHeader(address, scope, sentToken),
      },
    });
  }
  if (access.status === "disconnected") {
    const accountUrl = new URL("/cuenta", address).href;
    return new Response(
      `Este asistente está desconectado. Vuelve a permitirlo en ${accountUrl}.`,
      { status: 403, headers: { "Content-Type": "text/plain; charset=utf-8" } },
    );
  }
  return answerAssistant(request, access.ownerId, address, access.clientId);
}

function methodNotAllowed() {
  if (!assistantConfig().enabled) return new Response(null, { status: 404 });
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}

export const GET = methodNotAllowed;
export const DELETE = methodNotAllowed;
