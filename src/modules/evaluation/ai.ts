import type { SavedAnswers } from "./saved-answers";

export type AnswerKey =
  | { kind: "listings"; id: string }
  | { kind: "requests"; id: string; turn: number }
  | { kind: "explanations"; id: string };

export type Ai = <Result>(
  key: AnswerKey,
  call: () => Promise<Result>,
) => Promise<Result>;

async function withFetch<Result>(
  replacement: typeof fetch,
  apiKey: string | undefined,
  call: () => Promise<Result>,
): Promise<Result> {
  const realFetch = globalThis.fetch;
  const realKey = process.env.ANTHROPIC_API_KEY;
  globalThis.fetch = replacement;
  process.env.ANTHROPIC_API_KEY = apiKey;
  try {
    return await call();
  } finally {
    globalThis.fetch = realFetch;
    if (realKey === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = realKey;
  }
}

function savedAnswer(saved: SavedAnswers, key: AnswerKey): unknown {
  if (key.kind === "requests") return saved.requests[key.id]?.[key.turn];
  if (key.kind === "listings") return saved.listings[key.id];
  return saved.explanations[key.id];
}

function reply(answer: unknown): Response {
  return Response.json({
    id: "msg_saved",
    type: "message",
    role: "assistant",
    model: "saved",
    content: [{ type: "text", text: JSON.stringify(answer) }],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 0, output_tokens: 0 },
  });
}

export function replayAi(saved: SavedAnswers): Ai {
  return async (key, call) => {
    const answer = savedAnswer(saved, key);
    let missing = false;
    const replay: typeof fetch = async () => {
      missing = answer === undefined;
      return reply(answer ?? null);
    };
    const result = await withFetch(replay, "replay-no-key", call);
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

async function answerOf(response: Response): Promise<unknown> {
  const body = await response.clone().json();
  const text = body.content?.find(
    (block: { type: string }) => block.type === "text",
  )?.text;
  return text === undefined ? undefined : JSON.parse(text);
}

export function liveAi(into: SavedAnswers): Ai {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("A live run needs ANTHROPIC_API_KEY");
  const realFetch = globalThis.fetch;
  return (key, call) => {
    const recording: typeof fetch = async (input, init) => {
      // A failed call is recorded too, so that a replay reports it.
      record(into, key, null);
      const response = await realFetch(input, init);
      if (!response.ok) return response;
      const answer = await answerOf(response);
      if (answer !== undefined) record(into, key, answer);
      return response;
    };
    return withFetch(recording, apiKey, call);
  };
}
