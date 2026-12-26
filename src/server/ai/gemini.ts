import "server-only";
import { z } from "zod";
import type { ModelSettings } from "./ask-model";

const endpoint = "https://generativelanguage.googleapis.com/v1beta/models";
const firstRetryDelayMs = 500;
const retryableStatuses = [408, 409, 429];
// Gemini 2.5 takes a number of thinking tokens, which count against maxTokens, not a level.
const thinkingBudgets = { low: 1024, medium: 2048, high: 3072 };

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
  { finished: true; text: string } | { finished: false; reason: string };

export function geminiReply(body: unknown): GeminiReply {
  const reply = replySchema.safeParse(body);
  if (!reply.success) return { finished: false, reason: "UNREADABLE" };
  const { candidates, promptFeedback } = reply.data;
  const candidate = candidates?.[0];
  const reason =
    promptFeedback?.blockReason ?? candidate?.finishReason ?? "NO_CANDIDATE";
  if (reason !== "STOP") return { finished: false, reason };
  const parts = candidate?.content?.parts ?? [];
  const text = parts
    .filter((part) => !part.thought)
    .map((part) => part.text ?? "")
    .join("");
  return { finished: true, text };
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
    ? { thinkingBudget: thinkingBudgets[effort] }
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
  const delayMs = firstRetryDelayMs * 2 ** attempt;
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

export async function askGemini<Schema extends z.ZodType>({
  apiKey,
  settings,
  instructions,
  message,
  schema,
}: {
  apiKey: string;
  settings: ModelSettings;
  instructions: string;
  message: string;
  schema: Schema;
}): Promise<z.infer<Schema> | undefined> {
  const url = `${endpoint}/${encodeURIComponent(settings.model)}:generateContent`;
  const body = {
    systemInstruction: { parts: [{ text: instructions }] },
    contents: [{ role: "user", parts: [{ text: message }] }],
    generationConfig: {
      maxOutputTokens: settings.maxTokens,
      responseMimeType: "application/json",
      responseJsonSchema: jsonSchema(schema),
      thinkingConfig: thinkingConfig(settings),
    },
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
  if (reply.finished) return parseAnswer(reply.text, schema);
  console.warn("The model did not finish", reply.reason);
  return undefined;
}
