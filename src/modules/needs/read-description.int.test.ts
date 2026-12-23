import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lince, savedAnswer } from "../../../tests/saved-answers";
import { describeNeedsAction } from "./actions";

const text = "2 cuartos en Lince, máximo 2500, ojalá con balcón";

function reply(answer: unknown, stopReason = "end_turn") {
  return Response.json({
    id: "msg_saved",
    type: "message",
    role: "assistant",
    model: "claude-haiku-5-5",
    content: [{ type: "text", text: JSON.stringify(answer) }],
    stop_reason: stopReason,
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
  });
}

const api = vi.fn<typeof fetch>();

function sent() {
  return JSON.parse(String(api.mock.calls[0]?.[1]?.body));
}

describe("describeNeedsAction", () => {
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

  it("reads each stated need with its priority", async () => {
    api.mockResolvedValue(reply(lince));

    expect(await describeNeedsAction({ text })).toEqual({
      status: "read",
      draft: {
        budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
        districts: { slugs: ["lince"], priority: "must" },
        bedrooms: { min: 2, priority: "must" },
        balcony: { priority: "nice" },
      },
      uncovered: [],
      ignored: [],
    });
    expect(sent().model).toBe("claude-haiku-5-5");
  });

  it("reports districts and requirements it cannot hold", async () => {
    api.mockResolvedValue(
      reply(
        savedAnswer({
          districts: {
            names: ["jesus maria", "Barranco"],
            priority: "must",
          },
          otherRequirements: ["cerca del metro"],
        }),
      ),
    );

    expect(await describeNeedsAction({ text })).toMatchObject({
      draft: { districts: { slugs: ["jesus-maria"], priority: "must" } },
      uncovered: ["Barranco"],
      ignored: ["cerca del metro"],
    });
  });

  it("asks one question, and never a second one", async () => {
    const unclear = savedAnswer({ question: "¿Cuántos dormitorios?" });
    api.mockImplementation(async () => reply(unclear));

    expect(await describeNeedsAction({ text })).toEqual({
      status: "question",
      question: "¿Cuántos dormitorios?",
    });
    const followUp = { question: "¿Cuántos dormitorios?", answer: "No sé" };
    expect(await describeNeedsAction({ text, followUp })).toMatchObject({
      status: "read",
      draft: {},
    });
  });

  it("removes contacts from the text before sending it", async () => {
    api.mockResolvedValue(reply(lince));

    await describeNeedsAction({
      text: "Depa en Lince, 987 654 321",
      followUp: { question: "¿Precio?", answer: "ana@correo.pe" },
    });

    const [message] = sent().messages;
    expect(message.content).not.toMatch(/987|ana@/);
  });

  it.each([
    ["the service errors", () => new Response("{}", { status: 400 })],
    ["the answer breaks the format", () => reply({ budget: "mucho" })],
    ["the model refuses", () => reply(lince, "refusal")],
  ])("fails when %s, without logging the text", async (_, response) => {
    api.mockImplementation(async () => response());

    expect(await describeNeedsAction({ text })).toEqual({ status: "failed" });
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toMatch(
      /Lince|mucho/,
    );
  });

  it("fails without a key and calls nothing", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");

    expect(await describeNeedsAction({ text })).toEqual({ status: "failed" });
    expect(api).not.toHaveBeenCalled();
  });

  it("rejects text that is too long", async () => {
    await expect(
      describeNeedsAction({ text: "a".repeat(601) }),
    ).rejects.toThrow();
    expect(api).not.toHaveBeenCalled();
  });
});
