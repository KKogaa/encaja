import "server-only";
import { z } from "zod";
import { isClerkConfigured } from "@/server/auth/config";
import type { DailyLimit } from "./schema";

const initialDailyLimit: DailyLimit = 1;
const mcpPath = "/api/mcp";
const oauthScope = "openid";

const assistantUrlSchema = z
  .url()
  .refine(
    (value) => !value.includes("?") && !value.includes("#"),
    "ASSISTANT_URL must not contain a query or hash",
  )
  .refine((value) => {
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    const validProtocol =
      url.protocol === "https:" || (local && url.protocol === "http:");
    return (
      validProtocol &&
      url.pathname === mcpPath &&
      url.username === "" &&
      url.password === ""
    );
  });

function validAssistantAddress(): string | undefined {
  const parsed = assistantUrlSchema.safeParse(process.env.ASSISTANT_URL);
  return parsed.success ? parsed.data : undefined;
}

export function assistantConfig() {
  const address = validAssistantAddress();
  const enabled =
    process.env.ASSISTANT_ACCESS === "on" &&
    isClerkConfigured() &&
    address !== undefined;
  return {
    enabled,
    address: enabled ? address : "",
    scope: oauthScope,
    connectorName: "encaja",
    claudeConnectorsUrl: "https://claude.ai/customize/connectors",
    chatgptPluginsUrl: "https://chatgpt.com/plugins",
    tokenDays: 90,
    initialDailyLimit,
    savedHours: 24,
    repeatMinutes: 10,
    lastUseMinutes: 5,
    maxNameLength: 60,
    retryAfterSeconds: 30,
  };
}
