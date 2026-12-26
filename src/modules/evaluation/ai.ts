import { explainConfig } from "@/server/ai/explain-config";
import type { UncheckedCall } from "@/server/ai/call-tool";
import { geminiReply } from "@/server/ai/gemini";
import { geminiConfig } from "@/server/ai/gemini-config";
import { apiKeyVariable } from "@/server/ai/providers";
import { readingConfig } from "@/server/ai/reading-config";
import type { SavedAnswers } from "./saved-answers";

export type AnswerKey =
  | { kind: "listings"; id: string }
  | { kind: "requests"; id: string; turn: number }
  | { kind: "explanations"; id: string };

export type Ai = <Result>(
  key: AnswerKey,
  call: () => Promise<Result>,
) => Promise<Result>;

function setEnv(values: Record<string, string | undefined>) {
  for (const [name, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
}

async function withFetch<Result>(
  replacement: typeof fetch,
  keys: Record<string, string>,
  call: () => Promise<Result>,
): Promise<Result> {
  const realFetch = globalThis.fetch;
  const realKeys = Object.fromEntries(
    Object.keys(keys).map((name) => [name, process.env[name]]),
  );
  globalThis.fetch = replacement;
  setEnv(keys);
  try {
    return await call();
  } finally {
    globalThis.fetch = realFetch;
    setEnv(realKeys);
  }
}

function savedAnswer(saved: SavedAnswers, key: AnswerKey): unknown {
  if (key.kind === "requests") return saved.requests[key.id]?.[key.turn];
  if (key.kind === "listings") return saved.listings[key.id];
  return saved.explanations[key.id];
}

function isGeminiRequest(input: Parameters<typeof fetch>[0]): boolean {
  const url = input instanceof Request ? input.url : String(input);
  return url.startsWith(geminiConfig.url);
}

type SavedRequest = { question?: string | null } | null;

function toolCall(answer: unknown, turn: number): UncheckedCall {
  const { question = null, ...args } = (answer ??
    {}) as NonNullable<SavedRequest>;
  return question && turn === 0
    ? { name: "ask_renter", args: { question, ...args } }
    : { name: "search_homes", args };
}

function geminiAnswer(answer: unknown, call?: UncheckedCall): Response {
  const parts = [
    call ? { functionCall: call } : { text: JSON.stringify(answer) },
  ];
  return Response.json({
    candidates: [{ content: { parts }, finishReason: "STOP" }],
  });
}

function claudeAnswer(answer: unknown, call?: UncheckedCall): Response {
  const block = call
    ? { type: "tool_use", id: "toolu_saved", name: call.name, input: call.args }
    : { type: "text", text: JSON.stringify(answer) };
  return Response.json({
    id: "msg_saved",
    type: "message",
    role: "assistant",
    model: "saved",
    content: [block],
    stop_reason: call ? "tool_use" : "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 0, output_tokens: 0 },
  });
}

export function replayAi(saved: SavedAnswers): Ai {
  return async (key, call) => {
    const answer = savedAnswer(saved, key);
    let missing = false;
    const replay: typeof fetch = async (input) => {
      missing = answer === undefined;
      const reply = isGeminiRequest(input) ? geminiAnswer : claudeAnswer;
      return reply(
        answer ?? null,
        key.kind === "requests" ? toolCall(answer, key.turn) : undefined,
      );
    };
    const keys = {
      ANTHROPIC_API_KEY: "replay-no-key",
      GEMINI_API_KEY: "replay-no-key",
    };
    const result = await withFetch(replay, keys, call);
    if (missing) throw new Error(`No saved answer for ${key.kind} ${key.id}`);
    return result;
  };
}

function record(into: SavedAnswers, key: AnswerKey, answer: unknown) {
  if (key.kind !== "requests") {
    into[key.kind][key.id] = answer;
    return;
  }
  const turns = (into.requests[key.id] ??= []);
  turns[key.turn] = answer;
}

type Written = { text?: string; call?: UncheckedCall };

function writtenByGemini(body: unknown): Written {
  const reply = geminiReply(body);
  return reply.finished ? reply : {};
}

function writtenByClaude(body: {
  content?: { type: string; text?: string; name?: string; input?: unknown }[];
}): Written {
  const text = body.content?.find((block) => block.type === "text")?.text;
  const used = body.content?.find((block) => block.type === "tool_use");
  return { text, call: used && { name: used.name ?? "", args: used.input } };
}

async function answerOf(response: Response, gemini: boolean): Promise<unknown> {
  const body = await response.clone().json();
  const { text, call } = gemini ? writtenByGemini(body) : writtenByClaude(body);
  if (call) return { question: null, ...(call.args as object) };
  return text === undefined ? undefined : JSON.parse(text);
}

function requireKeys() {
  const models = [readingConfig().model, explainConfig().model];
  const missing = [...new Set(models.map(apiKeyVariable))].filter(
    (name) => !process.env[name],
  );
  if (missing.length > 0)
    throw new Error(`A live run needs ${missing.join(" and ")}`);
}

export function liveAi(into: SavedAnswers): Ai {
  requireKeys();
  const realFetch = globalThis.fetch;
  return (key, call) => {
    const recording: typeof fetch = async (input, init) => {
      // A failed call is recorded too, so that a replay reports it.
      record(into, key, null);
      const response = await realFetch(input, init);
      if (!response.ok) return response;
      const answer = await answerOf(response, isGeminiRequest(input));
      if (answer !== undefined) record(into, key, answer);
      return response;
    };
    return withFetch(recording, {}, call);
  };
}
