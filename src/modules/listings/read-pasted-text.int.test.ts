import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/server/db";
import { readListingAction } from "./actions";
import type { Answer } from "./reading";
import type { Facts } from "./schema";

const text = "Alquilo depa en Lince, 2 cuartos, 70 m2, S/ 2200 más S/ 250";
const facts: Facts = {
  rent: { amount: 2200, currency: "PEN" },
  maintenance: { amount: 250, currency: "PEN" },
  areaM2: 70,
  bedrooms: 2,
  district: "Lince",
};
const stated: Answer = { offer: "rental", ...facts };
const nothing: Answer = {
  offer: "rental",
  rent: null,
  maintenance: null,
  areaM2: null,
  bedrooms: null,
  district: null,
};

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

const api = vi.fn<typeof fetch>();

function sentText(): string {
  return JSON.parse(String(api.mock.calls[0]?.[1]?.body)).messages[0].content;
}

describe("readListingAction", () => {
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

  it("returns the facts and the source link, not the text", async () => {
    api.mockResolvedValue(reply(stated));

    expect(
      await readListingAction(`${text} https://portal.example/12`),
    ).toEqual({
      status: "read",
      listing: {
        facts,
        providedByRenter: [],
        source: {
          kind: "pasted",
          permission: "none",
          url: "https://portal.example/12",
        },
      },
    });
  });

  it("leaves unstated facts empty and names covered districts officially", async () => {
    api.mockResolvedValue(reply({ ...nothing, district: "jesus maria" }));

    expect(await readListingAction("Depa en jesus maria")).toMatchObject({
      listing: {
        facts: { rent: null, areaM2: null, district: "Jesús María" },
        source: { url: null },
      },
    });
  });

  it("keeps a district that encaja does not cover", async () => {
    api.mockResolvedValue(reply({ ...nothing, district: "Chaclacayo" }));

    expect(await readListingAction("Casa en Chaclacayo")).toMatchObject({
      listing: { facts: { district: "Chaclacayo" } },
    });
  });

  it("removes contacts and links before the text is sent", async () => {
    api.mockResolvedValue(reply(stated));

    await readListingAction(
      `${text}\n987 654 321 ana@correo.pe wa.me/51987654321 https://portal.example/12`,
    );

    expect(sentText()).toContain("S/ 2200");
    expect(sentText()).not.toMatch(/987|ana@|wa\.me|portal/);
  });

  it("asks for the text when it gets only a link, and opens nothing", async () => {
    expect(await readListingAction("https://portal.example/12")).toEqual({
      status: "rejected",
      reason: "link_only",
    });
    expect(api).not.toHaveBeenCalled();
  });

  it.each([
    ["sale", { ...stated, offer: "sale" }],
    ["not_a_rental", { ...nothing, offer: "other" }],
    ["no_facts", nothing],
  ])("rejects a text as %s and saves nothing", async (reason, answer) => {
    api.mockResolvedValue(reply(answer));
    const before = await getDb().listing.count();

    expect(await readListingAction(text)).toEqual({
      status: "rejected",
      reason,
    });
    expect(await getDb().listing.count()).toBe(before);
  });

  it("fails without a key and calls nothing", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");

    expect(await readListingAction(text)).toEqual({ status: "failed" });
    expect(api).not.toHaveBeenCalled();
  });

  it("fails on an unusable answer, without logging the text", async () => {
    api.mockResolvedValue(reply({ ...stated, rent: "Lince barato" }));

    expect(await readListingAction(text)).toEqual({ status: "failed" });
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(
      "Lince",
    );
  });

  it.each(["", " ", "a".repeat(6001)])(
    "refuses text of an invalid length",
    async (invalid) => {
      await expect(readListingAction(invalid)).rejects.toThrow();
      expect(api).not.toHaveBeenCalled();
    },
  );
});
