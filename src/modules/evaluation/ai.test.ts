import { afterEach, describe, expect, it, vi } from "vitest";
import { liveAi } from "./ai";
import type { SavedAnswers } from "./saved-answers";

describe("a live run", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("records a failed call, so that a replay reports it", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.stubGlobal("fetch", async () => new Response(null, { status: 500 }));
    const recorded: SavedAnswers = {
      origin: "planted",
      listings: {},
      requests: {},
      explanations: {},
    };
    const ai = liveAi(recorded);

    await ai({ kind: "listings", id: "A" }, () => fetch("https://model.test"));

    expect(recorded.listings).toEqual({ A: null });
  });
});
