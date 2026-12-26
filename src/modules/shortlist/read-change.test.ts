import { beforeEach, describe, expect, it, vi } from "vitest";
import { readChange } from "./read-change";
import { adjustInstructions, readRequest } from "./read-request";

const askModel = vi.hoisted(() => vi.fn());
vi.mock("@/server/ai/ask-model", () => ({ askModel }));

const emptyChange = { changes: [], near: [], other: [] };

describe("readChange", () => {
  beforeEach(() => {
    askModel.mockReset();
  });

  it("returns the change when the model asks no question", async () => {
    const request = {
      changes: [
        {
          need: "budget" as const,
          action: "lower" as const,
          value: null,
          currency: null,
          priority: null,
          districts: [],
        },
      ],
      near: [],
      other: [],
    };
    askModel.mockResolvedValue({ ...request, question: null });

    expect(await readChange({ text: "más barato" })).toEqual({
      status: "read",
      request,
    });
    const call = askModel.mock.calls[0]?.[0] as { instructions: string };
    expect(call.instructions).toContain(adjustInstructions);
    expect(call.instructions).toContain(
      "If the text is ambiguous or contradicts itself",
    );
  });

  it("returns a question before a follow-up answer", async () => {
    askModel.mockResolvedValue({
      ...emptyChange,
      question: "¿Cuánto menos quieres pagar?",
    });

    expect(await readChange({ text: "cambia el precio" })).toEqual({
      status: "question",
      question: "¿Cuánto menos quieres pagar?",
    });
  });

  it("ignores a second question after a follow-up answer and passes both lines", async () => {
    askModel.mockResolvedValue({
      ...emptyChange,
      question: "¿Algo más?",
    });

    expect(
      await readChange({
        text: "cambia el precio",
        followUp: {
          question: "¿Cuánto menos quieres pagar?",
          answer: "como quieras",
        },
      }),
    ).toEqual({
      status: "read",
      request: emptyChange,
    });
    const call = askModel.mock.calls[0]?.[0] as { message: string };
    expect(call.message).toBe(
      "cambia el precio\n\nPregunta: ¿Cuánto menos quieres pagar?\nRespuesta: como quieras",
    );
  });

  it("returns failed when the model call fails", async () => {
    askModel.mockResolvedValue(null);

    expect(await readChange({ text: "más barato" })).toEqual({
      status: "failed",
    });
  });

  it("keeps readRequest instructions unchanged without the question rule", async () => {
    askModel.mockResolvedValue(emptyChange);

    expect(await readRequest({ text: "más barato" })).toEqual({
      status: "read",
      request: emptyChange,
    });
    const call = askModel.mock.calls[0]?.[0] as { instructions: string };
    expect(call.instructions).toBe(adjustInstructions);
    expect(call.instructions).not.toContain("question");
  });
});
