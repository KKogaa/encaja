import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { explainShortlistAction } from "./actions";
import type { Explanation, Importance } from "./schema";

const home: Explanation = {
  unknowns: [],
  tradeoffs: [],
  reasons: [
    {
      need: "budget",
      priority: "must",
      text: "Cuesta S/ 1,000 menos que tu máximo",
    },
    {
      need: "districts",
      priority: "must",
      text: "Está en el distrito que pediste",
    },
  ],
};
const importance: Importance = {
  rank: 1,
  reasons: ["districts", "budget"],
  tradeoffs: [],
};
const api = vi.fn<typeof fetch>();

function reply(answer: unknown, stopReason = "end_turn") {
  return Response.json({
    id: "msg_saved",
    type: "message",
    role: "assistant",
    model: "claude-sonnet-5-6",
    content: [{ type: "text", text: JSON.stringify(answer) }],
    stop_reason: stopReason,
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
  });
}

function sent() {
  return JSON.parse(String(api.mock.calls[0]?.[1]?.body));
}

describe("explainShortlistAction", () => {
  beforeEach(() => {
    api.mockReset();
    vi.stubGlobal("fetch", api);
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("tells anyone, signed in or not, what matters most in each home", async () => {
    api.mockResolvedValue(reply({ homes: [importance] }));

    expect(await explainShortlistAction([home])).toEqual([importance]);
    expect(sent().model).toBe("claude-sonnet-5-6");
    expect(JSON.parse(sent().messages[0].content)).toEqual([
      { rank: 1, ...home },
    ]);
  });

  it("uses the model named in the settings", async () => {
    vi.stubEnv("AI_EXPLAIN_MODEL", "another-model");
    api.mockResolvedValue(reply({ homes: [] }));

    await explainShortlistAction([home]);

    expect(sent().model).toBe("another-model");
  });

  it("has nothing to add without a key, and calls nothing", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");

    expect(await explainShortlistAction([home])).toEqual([]);
    expect(api).not.toHaveBeenCalled();
  });

  it("calls nothing when no home has two claims to order", async () => {
    const oneReason = { ...home, reasons: home.reasons.slice(0, 1) };

    expect(await explainShortlistAction([oneReason])).toEqual([]);
    expect(api).not.toHaveBeenCalled();
  });

  it.each([
    ["fails", () => new Response("{}", { status: 500 })],
    ["is cut short", () => reply({ homes: [importance] }, "max_tokens")],
    [
      "names an unknown need",
      () => reply({ homes: [{ rank: 1, reasons: ["luz"], tradeoffs: [] }] }),
    ],
  ])("has nothing to add when the answer %s", async (_case, answer) => {
    api.mockImplementation(async () => answer());

    expect(await explainShortlistAction([home])).toEqual([]);
    const logged = JSON.stringify(vi.mocked(console.warn).mock.calls);
    expect(logged).not.toMatch(/luz|Cuesta/);
  });

  it("rejects a request that is not a shortlist's explanation", async () => {
    await expect(
      explainShortlistAction(Array.from({ length: 6 }, () => home)),
    ).rejects.toThrow();
    expect(api).not.toHaveBeenCalled();
  });
});
