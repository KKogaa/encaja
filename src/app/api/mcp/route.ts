import { answerAssistant } from "@/modules/assistant/answer-assistant";
import { assistantConfig } from "@/modules/assistant/config";
import { findTokenOwner } from "@/modules/assistant/data";

export async function POST(request: Request) {
  if (!assistantConfig().enabled) return new Response(null, { status: 404 });
  const ownerId = await findTokenOwner(request.headers.get("authorization"));
  if (!ownerId)
    return new Response(null, {
      status: 401,
      headers: { "WWW-Authenticate": "Bearer" },
    });
  return answerAssistant(request, ownerId);
}
