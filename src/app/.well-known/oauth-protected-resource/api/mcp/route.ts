import { assistantConfig } from "@/modules/assistant/config";
import { authorizationServer } from "@/server/auth/assistant-token";

export const dynamic = "force-dynamic";

export function GET() {
  const { enabled, address, scope } = assistantConfig();
  if (!enabled) return new Response(null, { status: 404 });
  return Response.json({
    resource: address,
    authorization_servers: [authorizationServer()],
    scopes_supported: [scope],
    bearer_methods_supported: ["header"],
  });
}
