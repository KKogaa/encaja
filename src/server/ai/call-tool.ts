import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import type { ModelSettings } from "./ask-model";
import { withClaude } from "./claude";
import { callGemini } from "./gemini";
import { apiKeyVariable, canForceTool, isGemini } from "./providers";
import { redactContacts } from "./redact";

export type Tool = {
  description: string;
  args: z.ZodObject;
  strict?: boolean;
};

type Tools = Record<string, Tool>;

/** A call as the model wrote it: neither its name nor its arguments are checked. */
export type WrittenCall = { name: string; args?: unknown };

export type ToolRequest = {
  apiKey: string;
  settings: ModelSettings;
  instructions: string;
  message: string;
  tools: Tools;
};

export type ToolCall<Offered extends Tools> = Offered extends unknown
  ? {
      [Name in keyof Offered]: {
        name: Name;
        args: z.infer<Offered[Name]["args"]>;
      };
    }[keyof Offered]
  : never;

async function callClaude({
  apiKey,
  settings,
  instructions,
  message,
  tools,
}: ToolRequest): Promise<WrittenCall | undefined> {
  const { model, maxTokens, effort } = settings;
  const response = await withClaude(apiKey, settings, (client) =>
    client.messages.create({
      model,
      max_tokens: maxTokens,
      system: instructions,
      messages: [{ role: "user", content: message }],
      ...(effort && { output_config: { effort } }),
      tools: Object.entries(tools).map(
        ([name, { description, args, strict }]) => ({
          name,
          description,
          input_schema: zodOutputFormat(args)
            .schema as Anthropic.Tool.InputSchema,
          ...(strict && { strict }),
        }),
      ),
      tool_choice: {
        type: canForceTool(model) ? "any" : "auto",
        disable_parallel_tool_use: true,
      },
    }),
  );
  if (!response) return undefined;
  if (response.stop_reason !== "tool_use") {
    console.warn("The model did not finish", response.stop_reason);
    return undefined;
  }
  const call = response.content.find((block) => block.type === "tool_use");
  return call && { name: call.name, args: call.input };
}

/** Only the model's first call counts, and only with arguments its tool accepts. */
export async function callTool<Offered extends Tools>({
  settings,
  message,
  ...request
}: {
  settings: ModelSettings;
  instructions: string;
  message: string;
  tools: Offered;
}): Promise<ToolCall<Offered> | undefined> {
  const apiKey = process.env[apiKeyVariable(settings.model)];
  if (!apiKey) return undefined;
  const ask = isGemini(settings.model) ? callGemini : callClaude;
  const call = await ask({
    ...request,
    apiKey,
    settings,
    message: redactContacts(message),
  });
  if (!call) return undefined;
  const { name } = call;
  if (!Object.hasOwn(request.tools, name)) {
    console.warn("The model cannot answer", "unknown tool");
    return undefined;
  }
  const args = request.tools[name]!.args.safeParse(call.args);
  if (args.success)
    return { name, args: args.data } as unknown as ToolCall<Offered>;
  console.warn("The model cannot answer", "schema mismatch");
  return undefined;
}
