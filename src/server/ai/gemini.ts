import "server-only";
import { z } from "zod";
import type { ModelSettings } from "./ask-model";
import type { ToolRequest, UncheckedCall } from "./call-tool";
import { geminiConfig } from "./gemini-config";

const retryableStatuses = [408, 409, 429];

const replySchema = z.object({
  candidates: z
    .array(
      z.object({
        finishReason: z.string().optional(),
        content: z
          .object({
            parts: z
              .array(
                z.object({
                  text: z.string().optional(),
                  thought: z.boolean().optional(),
                  functionCall: z
                    .object({ name: z.string(), args: z.unknown() })
                    .optional(),
                }),
              )
              .optional(),
          })
          .optional(),
      }),
    )
    .optional(),
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
});

type Posted =
  { ok: true; body: unknown } | { ok: false; retry: boolean; cause: string };

export type GeminiReply =
  | { finished: true; text: string; call?: UncheckedCall }
  | { finished: false; reason: string };

export function geminiReply(body: unknown): GeminiReply {
  const reply = replySchema.safeParse(body);
  if (!reply.success) return { finished: false, reason: "UNREADABLE" };
  const { candidates, promptFeedback } = reply.data;
  const candidate = candidates?.[0];
  const reason =
    promptFeedback?.blockReason ?? candidate?.finishReason ?? "NO_CANDIDATE";
  if (reason !== "STOP") return { finished: false, reason };
  const parts = (candidate?.content?.parts ?? []).filter(
    (part) => !part.thought,
  );
  const text = parts.map((part) => part.text ?? "").join("");
  const call = parts.find((part) => part.functionCall)?.functionCall;
  return { finished: true, text, call };
}

function jsonSchema(schema: z.ZodType) {
  return z.toJSONSchema(schema, {
    // Gemini ignores `const` but holds the answer to an `enum`.
    override: ({ jsonSchema }) => {
      if (typeof jsonSchema.const !== "string") return;
      jsonSchema.enum = [jsonSchema.const];
      delete jsonSchema.const;
    },
  });
}

function thinkingConfig({ model, effort }: ModelSettings) {
  if (!effort) return undefined;
  return model.startsWith("gemini-2.")
    ? { thinkingBudget: geminiConfig.thinkingBudgets[effort] }
    : { thinkingLevel: effort };
}

async function post(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Posted> {
  try {
    const signal = AbortSignal.timeout(timeoutMs);
    const response = await fetch(url, { ...init, signal });
    const { ok, status } = response;
    if (ok) return { ok, body: await response.json() };
    const retry = status >= 500 || retryableStatuses.includes(status);
    return { ok, retry, cause: `HTTP ${status}` };
  } catch (error) {
    if (error instanceof SyntaxError)
      return { ok: false, retry: false, cause: error.name };
    // A network failure is a TypeError; a timeout is a DOMException.
    if (error instanceof TypeError || error instanceof DOMException)
      return { ok: false, retry: true, cause: error.name };
    throw error;
  }
}

async function postWithRetries(
  url: string,
  init: RequestInit,
  limits: Pick<ModelSettings, "timeoutMs" | "maxRetries">,
  attempt = 0,
): Promise<Posted> {
  const { timeoutMs, maxRetries } = limits;
  const posted = await post(url, init, timeoutMs);
  if (posted.ok || !posted.retry || attempt >= maxRetries) return posted;
  const delayMs = geminiConfig.firstRetryDelayMs * 2 ** attempt;
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  return postWithRetries(url, init, limits, attempt + 1);
}

function parseAnswer<Schema extends z.ZodType>(
  text: string,
  schema: Schema,
): z.infer<Schema> | undefined {
  try {
    const answer = schema.safeParse(JSON.parse(text));
    if (answer.success) return answer.data;
    console.warn("The model cannot answer", "schema mismatch");
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    // The error's message can quote the answer, so only its type is logged.
    console.warn("The model cannot answer", error.name);
  }
  return undefined;
}

type GeminiRequest = {
  apiKey: string;
  settings: ModelSettings;
  instructions: string;
  message: string;
};

async function generate(
  { apiKey, settings, instructions, message }: GeminiRequest,
  {
    generationConfig,
    ...toolSettings
  }: { generationConfig?: object; tools?: object[]; toolConfig?: object },
): Promise<Extract<GeminiReply, { finished: true }> | undefined> {
  const url = `${geminiConfig.url}/${encodeURIComponent(settings.model)}:generateContent`;
  const body = {
    systemInstruction: { parts: [{ text: instructions }] },
    contents: [{ role: "user", parts: [{ text: message }] }],
    generationConfig: {
      maxOutputTokens: settings.maxTokens,
      thinkingConfig: thinkingConfig(settings),
      ...generationConfig,
    },
    ...toolSettings,
  };
  const posted = await postWithRetries(
    url,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(body),
    },
    settings,
  );
  if (!posted.ok) {
    console.warn("The model cannot answer", posted.cause);
    return undefined;
  }
  const reply = geminiReply(posted.body);
  if (reply.finished) return reply;
  console.warn("The model did not finish", reply.reason);
  return undefined;
}

export async function askGemini<Schema extends z.ZodType>({
  schema,
  ...request
}: GeminiRequest & { schema: Schema }): Promise<z.infer<Schema> | undefined> {
  const reply = await generate(request, {
    generationConfig: {
      responseMimeType: "application/json",
      responseJsonSchema: jsonSchema(schema),
    },
  });
  return reply && parseAnswer(reply.text, schema);
}

export async function callGemini({
  tools,
  ...request
}: ToolRequest): Promise<UncheckedCall | undefined> {
  const functionDeclarations = Object.entries(tools).map(
    ([name, { description, args }]) => ({
      name,
      description,
      parametersJsonSchema: jsonSchema(args),
    }),
  );
  const functionCallingConfig = {
    mode: "ANY",
    allowedFunctionNames: Object.keys(tools),
  };
  const reply = await generate(request, {
    tools: [{ functionDeclarations }],
    toolConfig: { functionCallingConfig },
  });
  if (reply && !reply.call)
    console.warn("The model cannot answer", "no tool call");
  return reply?.call;
}
