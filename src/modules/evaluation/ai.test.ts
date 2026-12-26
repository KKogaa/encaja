import { afterEach, describe, expect, it, vi } from "vitest";
import { geminiReply } from "@/server/ai/gemini";
import { liveAi, replayAi } from "./ai";
import type { SavedAnswers } from "./saved-answers";

function emptyAnswers(): SavedAnswers {
  return { origin: "planted", listings: {}, requests: {}, explanations: {} };
}

describe("a live run", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("records a failed call, so that a replay reports it", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.stubGlobal("fetch", async () => new Response(null, { status: 500 }));
    const recorded = emptyAnswers();
    const ai = liveAi(recorded);

    await ai({ kind: "listings", id: "A" }, () => fetch("https://model.test"));

    expect(recorded.listings).toEqual({ A: null });
  });

  it.each([
    ["claude-haiku-5-5", "gemini-3.5-flash-lite", "GEMINI_API_KEY"],
    ["gemini-3.5-flash-lite", "claude-sonnet-5-6", "ANTHROPIC_API_KEY"],
  ])("needs the key of each chosen model", (read, explain, missing) => {
    vi.stubEnv("AI_READ_MODEL", read);
    vi.stubEnv("AI_EXPLAIN_MODEL", explain);
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv(missing, "");

    expect(() => liveAi(emptyAnswers())).toThrow(`needs ${missing}`);
  });

  it("records what Gemini answered", async () => {
    vi.stubEnv("AI_READ_MODEL", "gemini-3.5-flash-lite");
    vi.stubEnv("AI_EXPLAIN_MODEL", "gemini-3.5-flash-lite");
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const content = { parts: [{ text: '{"rent":2000}' }] };
    vi.stubGlobal("fetch", async () =>
      Response.json({ candidates: [{ content, finishReason: "STOP" }] }),
    );
    const recorded = emptyAnswers();

    await liveAi(recorded)({ kind: "listings", id: "A" }, () =>
      fetch("https://generativelanguage.googleapis.com/v1beta/models/x"),
    );

    expect(recorded.listings).toEqual({ A: { rent: 2000 } });
  });
});

describe("a replay", () => {
  it("answers a Gemini request with the saved answer", async () => {
    const saved = { ...emptyAnswers(), listings: { A: { rent: 2000 } } };

    const response = await replayAi(saved)({ kind: "listings", id: "A" }, () =>
      fetch("https://generativelanguage.googleapis.com/v1beta/models/x"),
    );

    expect(geminiReply(await response.json())).toEqual({
      finished: true,
      text: '{"rent":2000}',
    });
  });
});
