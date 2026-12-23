import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readAdjustmentAction } from "./actions";

const request = {
  changes: [
    {
      need: "budget",
      action: "lower",
      value: null,
      currency: null,
      priority: null,
      districts: [],
    },
  ],
  near: [],
  other: [],
};

const api = vi.fn<typeof fetch>();

function reply(answer: unknown) {
  return Response.json({
    id: "msg_saved",
    type: "message",
    role: "assistant",
    model: "claude-haiku-5-5",
    content: [{ type: "text", text: JSON.stringify(answer) }],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
  });
}

describe("readAdjustmentAction", () => {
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

  it("reads the change and sends no contact details", async () => {
    api.mockResolvedValue(reply(request));

    expect(
      await readAdjustmentAction({ text: "más barato, llama al 987 654 321" }),
    ).toEqual({ status: "read", request });
    const sent = String(api.mock.calls[0]?.[1]?.body);
    expect(sent).toContain("[teléfono]");
    expect(sent).not.toContain("987");
  });

  it("fails when the answer is not a change", async () => {
    api.mockResolvedValue(reply({ changes: "todo" }));

    expect(await readAdjustmentAction({ text: "más barato" })).toEqual({
      status: "failed",
    });
  });

  it("rejects an empty request", async () => {
    await expect(readAdjustmentAction({ text: " " })).rejects.toThrow();
    expect(api).not.toHaveBeenCalled();
  });
});
