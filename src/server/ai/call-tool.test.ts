// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { ModelSettings } from "./ask-model";
import { callTool } from "./call-tool";

const settings = { timeoutMs: 1000, maxRetries: 0, maxTokens: 4096 };
const search = z.object({ rent: z.int().positive().nullable() });
const tools = {
  search_homes: { description: "Searches", args: search, strict: true },
  ask_renter: {
    description: "Asks",
    args: z.object({ question: z.string().min(1) }),
  },
};

const fetched = vi.fn<typeof fetch>();
const warn = vi.fn();

type Written = { name?: string; args?: unknown; text?: string };

function geminiReplies(parts: Written[], finishReason = "STOP") {
  const content = {
    parts: parts.map(({ text, ...functionCall }) =>
      text === undefined ? { functionCall } : { text },
    ),
  };
  return async () => Response.json({ candidates: [{ content, finishReason }] });
}

function claudeReplies(parts: Written[], stop_reason = "tool_use") {
  const content = parts.map(({ text, name, args }, index) =>
    text === undefined
      ? { type: "tool_use", id: `toolu_${index}`, name, input: args }
      : { type: "text", text },
  );
  return async () =>
    Response.json({
      id: "msg_1",
      type: "message",
      role: "assistant",
      model: "claude",
      content,
      stop_reason,
      usage: { input_tokens: 0, output_tokens: 0 },
    });
}

const gemini = {
  model: "gemini-3.5-flash-lite",
  replies: geminiReplies,
  key: "GEMINI_API_KEY",
  cutOff: "MAX_TOKENS",
  refused: "SAFETY",
  textOnly: "STOP",
};
const claude = {
  model: "claude-haiku-5-5",
  replies: claudeReplies,
  key: "ANTHROPIC_API_KEY",
  cutOff: "max_tokens",
  refused: "refusal",
  textOnly: "end_turn",
};

function call(
  model: string,
  changes: Partial<ModelSettings> = {},
  message = "Busco depa",
) {
  return callTool({
    settings: { model, ...settings, ...changes },
    instructions: "Read it",
    message,
    tools,
  });
}

function sent() {
  return JSON.parse(String(fetched.mock.calls[0]![1]?.body));
}

const found = { name: "search_homes", args: { rent: 2000 } };

beforeEach(() => {
  fetched.mockReset();
  warn.mockReset();
  vi.stubGlobal("fetch", fetched);
  vi.spyOn(console, "warn").mockImplementation(warn);
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe.each([
  ["Gemini", gemini],
  ["Claude", claude],
])("callTool with %s", (_, provider) => {
  const { model, replies } = provider;

  it.each([
    ["the call", [found]],
    ["the first of two calls", [found, { ...found, args: { rent: 9 } }]],
    ["the call beside a text", [{ text: "Voy a buscar" }, found]],
    [
      "only the arguments that the tool has",
      [{ ...found, args: { rent: 2000, pay: true, ownerId: "other" } }],
    ],
  ])("returns %s", async (_, parts) => {
    fetched.mockImplementation(replies(parts));

    expect(await call(model)).toEqual(found);
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      "a tool that wasn't offered",
      replies([{ name: "secret_tool", args: {} }]),
    ],
    ["a built-in property's name", replies([{ name: "toString", args: {} }])],
    [
      "an unknown tool before a valid call",
      replies([{ name: "secret_tool", args: {} }, found]),
    ],
    [
      "arguments that the tool refuses",
      replies([{ name: "search_homes", args: { rent: "secret" } }]),
    ],
    ["no arguments", replies([{ name: "search_homes" }])],
    [
      "a call written as text",
      replies(
        [{ text: 'secret search_homes({"rent":2000})' }],
        provider.textOnly,
      ),
    ],
    ["nothing", replies([], provider.textOnly)],
    ["a call that was cut off", replies([found], provider.cutOff)],
    ["a refusal", replies([found], provider.refused)],
    ["an error", async () => new Response("secret", { status: 400 })],
  ])("returns nothing for %s and logs no content", async (_, reply) => {
    fetched.mockImplementation(reply);

    expect(await call(model, { maxRetries: 2 })).toBeUndefined();
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/secret|test-key/);
  });

  it("removes contacts from the message", async () => {
    fetched.mockImplementation(replies([found]));

    await call(model, {}, "Llamar al 987 654 321 o a ana@example.com");

    expect(JSON.stringify(sent())).toContain("Llamar al");
    expect(JSON.stringify(sent())).not.toMatch(/987|example\.com/);
  });

  it("does not call without its key", async () => {
    vi.stubEnv(provider.key, "");

    expect(await call(model)).toBeUndefined();
    expect(fetched).not.toHaveBeenCalled();
  });

  it("gives up after the timeout", async () => {
    fetched.mockImplementation(
      (_, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
        }),
    );

    expect(await call(model, { timeoutMs: 5 })).toBeUndefined();
  });
});

describe("the request for a tool call", () => {
  it("makes Gemini call one of the offered functions", async () => {
    fetched.mockImplementation(geminiReplies([found]));

    await call(gemini.model);

    const { tools: offered, toolConfig, generationConfig } = sent();
    expect(offered).toEqual([
      {
        functionDeclarations: [
          {
            name: "search_homes",
            description: "Searches",
            parametersJsonSchema: expect.objectContaining({ type: "object" }),
          },
          {
            name: "ask_renter",
            description: "Asks",
            parametersJsonSchema: expect.objectContaining({ type: "object" }),
          },
        ],
      },
    ]);
    expect(toolConfig).toEqual({
      functionCallingConfig: {
        mode: "ANY",
        allowedFunctionNames: ["search_homes", "ask_renter"],
      },
    });
    expect(generationConfig).toEqual({ maxOutputTokens: 4096 });
  });

  it.each([
    ["claude-haiku-5-5", "any"],
    ["claude-sonnet-5-6", "auto"],
    ["claude-opus-5-6", "auto"],
  ])("lets %s make one call, with the choice %s", async (model, type) => {
    fetched.mockImplementation(claudeReplies([found]));

    await call(model);

    const { tools: offered, tool_choice } = sent();
    expect(tool_choice).toEqual({ type, disable_parallel_tool_use: true });
    expect(offered).toEqual([
      expect.objectContaining({ name: "search_homes", strict: true }),
      expect.not.objectContaining({ strict: expect.anything() }),
    ]);
    expect(offered[0].input_schema).toMatchObject({
      type: "object",
      required: ["rent"],
      additionalProperties: false,
    });
  });
});
