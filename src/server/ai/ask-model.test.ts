// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { askModel, type ModelSettings } from "./ask-model";

const settings: ModelSettings = {
  model: "gemini-3.5-flash-lite",
  timeoutMs: 1000,
  maxRetries: 0,
  maxTokens: 4096,
};
const schema = z.object({
  rent: z.union([z.number(), z.literal("included")]),
});

const fetched = vi.fn<typeof fetch>();
const warn = vi.fn();

function replies(text: string, finishReason = "STOP") {
  const parts = [{ text: "thinking", thought: true }, { text }];
  return async () =>
    Response.json({ candidates: [{ content: { parts }, finishReason }] });
}

function ask(changes: Partial<ModelSettings> = {}, message = "Alquilo depa") {
  return askModel({
    settings: { ...settings, ...changes },
    instructions: "Read it",
    message,
    schema,
  });
}

function sent() {
  const [url, init] = fetched.mock.calls[0]!;
  const headers = new Headers(init?.headers);
  return { url: String(url), headers, body: JSON.parse(String(init?.body)) };
}

beforeEach(() => {
  fetched.mockReset();
  warn.mockReset();
  vi.stubGlobal("fetch", fetched);
  vi.spyOn(console, "warn").mockImplementation(warn);
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("askModel with a Gemini model", () => {
  it("answers with what the schema reads, leaving thoughts out", async () => {
    fetched.mockImplementation(replies('{"rent":2000}'));

    expect(await ask()).toEqual({ rent: 2000 });
  });

  it("sends the instructions, the limit and the schema to the model", async () => {
    fetched.mockImplementation(replies('{"rent":2000}'));

    await ask();

    const { url, headers, body } = sent();
    expect(url).toMatch(/\/models\/gemini-3\.5-flash-lite:generateContent$/);
    expect(headers.get("x-goog-api-key")).toBe("test-key");
    expect(body.systemInstruction).toEqual({ parts: [{ text: "Read it" }] });
    expect(body.generationConfig).toMatchObject({
      maxOutputTokens: 4096,
      responseMimeType: "application/json",
    });
    expect(body.generationConfig.responseJsonSchema.properties.rent).toEqual({
      anyOf: [{ type: "number" }, { type: "string", enum: ["included"] }],
    });
    expect(body.generationConfig).not.toHaveProperty("thinkingConfig");
  });

  it.each([
    ["gemini-3.5-flash-lite", { thinkingLevel: "low" }],
    ["gemini-2.5-flash-lite", { thinkingBudget: 1024 }],
  ])("applies the effort to %s", async (model, thinking) => {
    fetched.mockImplementation(replies('{"rent":2000}'));

    await ask({ model, effort: "low" });

    expect(sent().body.generationConfig.thinkingConfig).toEqual(thinking);
  });

  it("removes contacts from the message", async () => {
    fetched.mockImplementation(replies('{"rent":2000}'));

    await ask({}, "Llamar al 987 654 321 o a ana@example.com");

    const text = sent().body.contents[0].parts[0].text;
    expect(text).not.toMatch(/987|example\.com/);
  });

  it("does not call without its key", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "other-key");

    expect(await ask()).toBeUndefined();
    expect(fetched).not.toHaveBeenCalled();
  });

  it.each([
    ["cut off", replies('{"rent":20', "MAX_TOKENS")],
    ["stopped for safety", replies('{"rent":2000}', "SAFETY")],
    ["not JSON", replies("secret text")],
    ["another shape", replies('{"rent":"secret text"}')],
    [
      "blocked",
      async () => Response.json({ promptFeedback: { blockReason: "OTHER" } }),
    ],
    ["not a reply", async () => new Response("secret text")],
    ["refused", async () => new Response("secret text", { status: 400 })],
  ])("gives no answer when it is %s", async (_, reply) => {
    fetched.mockImplementation(reply);

    expect(await ask({ maxRetries: 2 })).toBeUndefined();
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/secret|test-key/);
  });

  it("retries a failure that may pass", async () => {
    fetched
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockImplementation(replies('{"rent":2000}'));

    expect(await ask({ maxRetries: 1 })).toEqual({ rent: 2000 });
  });

  it("gives up after the timeout", async () => {
    fetched.mockImplementation(
      (_, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(init.signal?.reason),
          );
        }),
    );

    expect(await ask({ timeoutMs: 5 })).toBeUndefined();
  });
});

describe("askModel with a Claude model", () => {
  it("does not take Gemini's key", async () => {
    expect(await ask({ model: "claude-haiku-5-5" })).toBeUndefined();
    expect(fetched).not.toHaveBeenCalled();
  });
});
