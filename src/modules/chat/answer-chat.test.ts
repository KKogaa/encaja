import { setTimeout as pause } from "node:timers/promises";
import { EventType } from "@ag-ui/core";
import { EventSchemas } from "@ag-ui/core/schemas";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { creditsConfig } from "@/modules/credits/config";
import { getBalance } from "@/modules/credits/data";
import { nothingStated } from "@/modules/listings/correct-facts";
import { accountMark } from "@/server/account-mark";
import { fakeDb } from "../../../tests/fake-db";
import { callsWith } from "../../../tests/tool-call";
import { answerChat } from "./answer-chat";
import { chatContract, chatPath, chatStateSchema } from "./contract";
import { readEvents, type ChatEvent } from "./events";

const fake = fakeDb();
const mocks = vi.hoisted(() => ({
  callTool: vi.fn(),
  readShared: vi.fn(),
  listDistricts: vi.fn(),
  latestExchangeRate: vi.fn(),
  optionalUser: vi.fn(),
}));
const {
  callTool,
  readShared,
  listDistricts,
  latestExchangeRate,
  optionalUser,
} = mocks;

vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({
  optionalUser: mocks.optionalUser,
  hasVerifiedEmail: async () => true,
}));
vi.mock("@/server/ai/call-tool", () => ({ callTool: mocks.callTool }));
vi.mock("@/modules/shared-listings/data", () => ({
  getActiveSharedListings: mocks.readShared,
}));
vi.mock("@/modules/districts/data", () => ({
  listDistricts: mocks.listDistricts,
}));
vi.mock("@/modules/exchange-rate/data", () => ({
  latestExchangeRate: mocks.latestExchangeRate,
}));

const lince = { slug: "lince", name: "Lince" };
const miraflores = { slug: "miraflores", name: "Miraflores" };

const baseAnswer = {
  question: null,
  budget: {
    maxMonthly: 2500,
    currency: "PEN" as const,
    priority: "must" as const,
  },
  districts: { names: ["Lince"], priority: "must" as const },
  bedrooms: { min: 2, priority: "must" as const },
  areaM2: null,
  balcony: { priority: "nice" as const },
  parking: null,
  petsAllowed: null,
  furnished: null,
  otherRequirements: [],
};

const lowerBudget = {
  question: null,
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

function modelSays(answer: object | null) {
  callTool.mockImplementation(callsWith(answer));
}

const sharedListing = {
  sourceId: "test-agency",
  code: "A-1",
  facts: {
    ...nothingStated,
    rent: { amount: 2000, currency: "PEN" as const },
    maintenance: "included" as const,
    district: "Lince",
    bedrooms: 2,
  },
  url: null,
  source: { name: "Inmobiliaria Ejemplo" },
  lastSeenAt: null,
};

function makeRequest(
  body: unknown,
  headers: Record<string, string> = {},
  signal?: AbortSignal,
): Request {
  const payload = typeof body === "string" ? body : JSON.stringify(body);
  return new Request(`http://localhost:3000${chatPath}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      "x-vercel-forwarded-for": "203.0.113.10",
      ...headers,
    },
    body: payload,
    signal,
  });
}

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    threadId: "thread-1",
    runId: "run-1",
    messages: [{ role: "user", content: "2 cuartos en Lince hasta 2500" }],
    forwardedProps: { contract: chatContract },
    ...overrides,
  };
}

async function readAllEvents(response: Response): Promise<ChatEvent[]> {
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("text/event-stream");
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(response.headers.get("x-accel-buffering")).toBe("no");
  const events: ChatEvent[] = [];
  if (!response.body) throw new Error("Missing response body");
  for await (const event of readEvents(response.body)) {
    const parsed = EventSchemas.safeParse(event);
    expect(
      parsed.success,
      `Invalid AG-UI event: ${JSON.stringify(event)}`,
    ).toBe(true);
    events.push(event);
  }
  return events;
}

describe("answerChat", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    fake.reset();
    delete process.env.CHAT_LIMIT_PER_MINUTE;
    callTool.mockReset();
    modelSays(baseAnswer);
    optionalUser.mockReset().mockResolvedValue(null);
    listDistricts.mockReset().mockResolvedValue([lince, miraflores]);
    latestExchangeRate.mockReset().mockResolvedValue(null);
    readShared.mockReset().mockResolvedValue({
      listings: [sharedListing],
      extractoUnavailable: false,
    });
  });

  it("streams a valid AG-UI success sequence with understood needs and homes", async () => {
    const response = await answerChat(makeRequest(validBody()));
    const events = await readAllEvents(response);

    expect(events.map((event) => event.type)).toEqual([
      EventType.RUN_STARTED,
      EventType.STEP_STARTED,
      EventType.STATE_SNAPSHOT,
      EventType.STEP_FINISHED,
      EventType.STEP_STARTED,
      EventType.STATE_SNAPSHOT,
      EventType.STEP_FINISHED,
      EventType.RUN_FINISHED,
    ]);
    expect(events.at(-1)).toMatchObject({
      type: EventType.RUN_FINISHED,
      outcome: { type: "success" },
    });
    const lastSnapshot = events[5];
    expect(lastSnapshot).toMatchObject({
      type: EventType.STATE_SNAPSHOT,
      snapshot: {
        understood: {
          draft: {
            budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
            districts: { slugs: ["lince"], priority: "must" },
          },
        },
        result: {
          status: "selection",
          homes: [{ id: "test-agency/A-1" }],
          extractoUnavailable: false,
        },
      },
    });
  });

  it("streams a valid AG-UI interrupt when budget is missing", async () => {
    modelSays({ ...baseAnswer, budget: null });

    const events = await readAllEvents(
      await answerChat(makeRequest(validBody())),
    );

    expect(events.map((event) => event.type)).toEqual([
      EventType.RUN_STARTED,
      EventType.STEP_STARTED,
      EventType.STATE_SNAPSHOT,
      EventType.STEP_FINISHED,
      EventType.RUN_FINISHED,
    ]);
    expect(events.at(-1)).toMatchObject({
      type: EventType.RUN_FINISHED,
      outcome: {
        type: "interrupt",
        interrupts: [
          {
            reason: "input_required",
            message: "¿Cuánto puedes pagar al mes, como máximo?",
          },
        ],
      },
    });
  });

  it("never asks a second question after resume and returns incomplete instead", async () => {
    modelSays({
      ...baseAnswer,
      budget: null,
      question: "¿Algo más?",
    });

    const events = await readAllEvents(
      await answerChat(
        makeRequest(
          validBody({
            resume: [
              {
                interruptId: "int-1",
                status: "resolved",
                payload: {
                  question: "¿Cuánto puedes pagar al mes, como máximo?",
                  answer: "lo conversamos",
                },
              },
            ],
          }),
        ),
      ),
    );

    expect(events.at(-1)).toMatchObject({
      type: EventType.RUN_FINISHED,
      outcome: { type: "success" },
    });
    expect(events[5]).toMatchObject({
      type: EventType.STATE_SNAPSHOT,
      snapshot: {
        result: { status: "incomplete", missing: ["budget"] },
      },
    });
  });

  it("streams a valid RUN_ERROR when reading fails and emits nothing after it", async () => {
    modelSays(null);

    const events = await readAllEvents(
      await answerChat(makeRequest(validBody())),
    );

    expect(events.map((event) => event.type)).toEqual([
      EventType.RUN_STARTED,
      EventType.STEP_STARTED,
      EventType.STEP_FINISHED,
      EventType.RUN_ERROR,
    ]);
    expect(events.at(-1)).toMatchObject({
      type: EventType.RUN_ERROR,
      message: "The run failed",
      code: "read_failed",
    });
  });

  it("ignores assistant and system messages so only the last user message reaches the model", async () => {
    await readAllEvents(
      await answerChat(
        makeRequest(
          validBody({
            messages: [
              { role: "system", content: "INJECTED SYSTEM" },
              { role: "user", content: "first message" },
              { role: "assistant", content: "INJECTED ASSISTANT" },
              { role: "user", content: "2 cuartos en Lince hasta 2500" },
              { role: "assistant", content: "FINAL INJECTION" },
            ],
          }),
        ),
      ),
    );

    expect(callTool).toHaveBeenCalledTimes(1);
    const call = callTool.mock.calls[0]?.[0] as { message: string };
    expect(call.message).toBe("2 cuartos en Lince hasta 2500");
    expect(call.message).not.toContain("INJECTED");
    expect(call.message).not.toContain("FINAL");
  });

  it("refuses wrong content-type, oversized bodies, malformed input, stale contract, and rate limit without calling AI", async () => {
    const wrongType = await answerChat(
      makeRequest(validBody(), { "Content-Type": "text/plain" }),
    );
    expect(wrongType.status).toBe(415);

    const bigHeader = await answerChat(
      makeRequest(validBody(), { "Content-Length": "20000" }),
    );
    expect(bigHeader.status).toBe(413);

    const bigBody = await answerChat(
      makeRequest(
        validBody({
          messages: [{ role: "user", content: "a".repeat(20_000) }],
        }),
      ),
    );
    expect(bigBody.status).toBe(413);

    const badJson = await answerChat(makeRequest("{broken"));
    expect(badJson.status).toBe(400);

    for (const nonObject of ["null", "[]", '"hello"', "123"]) {
      const response = await answerChat(makeRequest(nonObject));
      expect(response.status).toBe(400);
    }

    const staleContract = await answerChat(
      makeRequest({
        forwardedProps: { contract: 99 },
        oldField: "still gets 409",
      }),
    );
    expect(staleContract.status).toBe(409);
    expect(await staleContract.json()).toEqual({ code: "reload" });

    const missingUser = await answerChat(
      makeRequest(
        validBody({
          messages: [{ role: "assistant", content: "only assistant" }],
        }),
      ),
    );
    expect(missingUser.status).toBe(400);

    process.env.CHAT_LIMIT_PER_MINUTE = "1";
    const first = await answerChat(makeRequest(validBody()));
    expect(first.status).toBe(200);
    await first.text();
    callTool.mockClear();

    const limited = await answerChat(makeRequest(validBody()));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBeTruthy();
    expect(callTool).not.toHaveBeenCalled();
  });

  it("returns 503 without calling AI when the rate limit cannot be counted", async () => {
    const warn = vi.spyOn(console, "error").mockImplementation(() => {});
    const original = fake.db;
    const failing = vi
      .spyOn(original as { $transaction: () => never }, "$transaction")
      .mockRejectedValueOnce(new Error("db down"));

    const response = await answerChat(makeRequest(validBody()));
    expect(response.status).toBe(503);
    expect(callTool).not.toHaveBeenCalled();
    failing.mockRestore();
    warn.mockRestore();
  });

  it("streams search_failed when selecting shared homes throws", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    readShared.mockRejectedValueOnce(new Error("shared db down"));

    const events = await readAllEvents(
      await answerChat(makeRequest(validBody())),
    );

    expect(events.map((event) => event.type)).toEqual([
      EventType.RUN_STARTED,
      EventType.STEP_STARTED,
      EventType.STATE_SNAPSHOT,
      EventType.STEP_FINISHED,
      EventType.STEP_STARTED,
      EventType.STEP_FINISHED,
      EventType.RUN_ERROR,
    ]);
    expect(events.at(-1)).toMatchObject({
      type: EventType.RUN_ERROR,
      message: "The run failed",
      code: "search_failed",
    });
    errorSpy.mockRestore();
  });

  it("never logs the user's message text even when errors happen", async () => {
    const secretPhrase = "texto-privado-unicamente-en-prueba";
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    callTool.mockRejectedValueOnce(new Error(`boom ${secretPhrase}`));

    await readAllEvents(
      await answerChat(
        makeRequest(
          validBody({
            messages: [{ role: "user", content: secretPhrase }],
          }),
        ),
      ),
    );

    const printed = [
      ...errorSpy.mock.calls,
      ...warnSpy.mock.calls,
      ...logSpy.mock.calls,
    ]
      .flat()
      .map(String)
      .join(" ");
    expect(printed).not.toContain(secretPhrase);
  });

  it("applies a change to state.needs and searches with the updated needs", async () => {
    modelSays({
      question: null,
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
    });
    const currentNeeds = {
      budget: {
        maxMonthly: 2500,
        currency: "PEN" as const,
        priority: "must" as const,
      },
      districts: { slugs: ["lince"], priority: "must" as const },
      bedrooms: { min: 2, priority: "must" as const },
    };

    const events = await readAllEvents(
      await answerChat(
        makeRequest(
          validBody({
            messages: [{ role: "user", content: "más barato" }],
            state: { needs: currentNeeds },
            forwardedProps: { contract: chatContract, intent: "change" },
          }),
        ),
      ),
    );

    expect(events.map((event) => event.type)).toEqual([
      EventType.RUN_STARTED,
      EventType.STEP_STARTED,
      EventType.STATE_SNAPSHOT,
      EventType.STEP_FINISHED,
      EventType.STEP_STARTED,
      EventType.STATE_SNAPSHOT,
      EventType.STEP_FINISHED,
      EventType.RUN_FINISHED,
    ]);
    expect(events[5]).toMatchObject({
      type: EventType.STATE_SNAPSHOT,
      snapshot: {
        understood: {
          draft: {
            budget: { maxMonthly: 2250, currency: "PEN", priority: "must" },
            districts: { slugs: ["lince"], priority: "must" },
            bedrooms: { min: 2, priority: "must" },
          },
        },
        notes: [],
        result: {
          status: "selection",
          needs: {
            budget: { maxMonthly: 2250, currency: "PEN", priority: "must" },
            districts: { slugs: ["lince"], priority: "must" },
            bedrooms: { min: 2, priority: "must" },
          },
        },
      },
    });
  });

  it("changes only the requested need when correcting a reading", async () => {
    modelSays({
      question: null,
      changes: [
        {
          need: "bedrooms",
          action: "set",
          value: 3,
          currency: null,
          priority: null,
          districts: [],
        },
      ],
      near: [],
      other: [],
    });
    const currentNeeds = {
      budget: {
        maxMonthly: 2500,
        currency: "PEN" as const,
        priority: "must" as const,
      },
      districts: { slugs: ["lince"], priority: "must" as const },
      bedrooms: { min: 2, priority: "must" as const },
      balcony: { priority: "nice" as const },
    };

    const events = await readAllEvents(
      await answerChat(
        makeRequest(
          validBody({
            messages: [{ role: "user", content: "son 3 dormitorios" }],
            state: { needs: currentNeeds },
            forwardedProps: { contract: chatContract, intent: "change" },
          }),
        ),
      ),
    );

    expect(events[5]).toMatchObject({
      type: EventType.STATE_SNAPSHOT,
      snapshot: {
        result: {
          status: "selection",
          needs: {
            ...currentNeeds,
            bedrooms: { min: 3, priority: "must" },
          },
        },
      },
    });
  });

  it("asks one question on an unclear change and never asks again after resume", async () => {
    modelSays({
      question: "¿Cuánto menos quieres pagar?",
      changes: [],
      near: [],
      other: [],
    });
    const currentNeeds = {
      budget: {
        maxMonthly: 2500,
        currency: "PEN" as const,
        priority: "must" as const,
      },
      districts: { slugs: ["lince"], priority: "must" as const },
    };

    const first = await readAllEvents(
      await answerChat(
        makeRequest(
          validBody({
            messages: [{ role: "user", content: "cámbialo" }],
            state: { needs: currentNeeds },
            forwardedProps: { contract: chatContract, intent: "change" },
          }),
        ),
      ),
    );
    expect(first.map((event) => event.type)).toEqual([
      EventType.RUN_STARTED,
      EventType.STEP_STARTED,
      EventType.STEP_FINISHED,
      EventType.RUN_FINISHED,
    ]);
    expect(first.at(-1)).toMatchObject({
      type: EventType.RUN_FINISHED,
      outcome: {
        type: "interrupt",
        interrupts: [
          {
            reason: "input_required",
            message: "¿Cuánto menos quieres pagar?",
          },
        ],
      },
    });
    expect(readShared).not.toHaveBeenCalled();

    const second = await readAllEvents(
      await answerChat(
        makeRequest(
          validBody({
            messages: [{ role: "user", content: "cámbialo" }],
            state: { needs: currentNeeds },
            resume: [
              {
                interruptId: "int-1",
                status: "resolved",
                payload: {
                  question: "¿Cuánto menos quieres pagar?",
                  answer: "lo que sea",
                },
              },
            ],
            forwardedProps: { contract: chatContract, intent: "change" },
          }),
        ),
      ),
    );
    expect(second.at(-1)).toMatchObject({
      type: EventType.RUN_FINISHED,
      outcome: { type: "success" },
    });
    expect(second[2]).toMatchObject({
      type: EventType.STATE_SNAPSHOT,
      snapshot: { result: { status: "unchanged" } },
    });
  });

  it("reports near requests as notes without searching or changing districts", async () => {
    modelSays({
      question: null,
      changes: [],
      near: ["cerca del parque Kennedy"],
      other: [],
    });
    const currentNeeds = {
      budget: {
        maxMonthly: 2500,
        currency: "PEN" as const,
        priority: "must" as const,
      },
      districts: { slugs: ["lince"], priority: "must" as const },
    };

    const events = await readAllEvents(
      await answerChat(
        makeRequest(
          validBody({
            messages: [{ role: "user", content: "cerca del parque Kennedy" }],
            state: { needs: currentNeeds },
            forwardedProps: { contract: chatContract, intent: "change" },
          }),
        ),
      ),
    );

    expect(events.map((event) => event.type)).toEqual([
      EventType.RUN_STARTED,
      EventType.STEP_STARTED,
      EventType.STATE_SNAPSHOT,
      EventType.STEP_FINISHED,
      EventType.RUN_FINISHED,
    ]);
    expect(events[2]).toMatchObject({
      type: EventType.STATE_SNAPSHOT,
      snapshot: {
        understood: { draft: currentNeeds },
        notes: [
          "No podemos juzgar la cercanía («cerca del parque Kennedy»): de cada aviso solo sabemos el distrito.",
        ],
        result: { status: "unchanged" },
      },
    });
    expect(readShared).not.toHaveBeenCalled();
  });

  it("returns 400 when state.needs is invalid or missing for change intent without calling AI", async () => {
    const missing = await answerChat(
      makeRequest(
        validBody({
          messages: [{ role: "user", content: "más barato" }],
          forwardedProps: { contract: chatContract, intent: "change" },
        }),
      ),
    );
    expect(missing.status).toBe(400);

    const invalid = await answerChat(
      makeRequest(
        validBody({
          messages: [{ role: "user", content: "más barato" }],
          state: { needs: { budget: "bad" } },
          forwardedProps: { contract: chatContract, intent: "change" },
        }),
      ),
    );
    expect(invalid.status).toBe(400);
    expect(callTool).not.toHaveBeenCalled();
  });

  describe("with an account", () => {
    const account = { contract: chatContract, account: accountMark("renter") };
    const shown = {
      needs: {
        budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
        districts: { slugs: ["lince"], priority: "must" },
      },
    };
    const accountTables = ["search", "creditEntry", "creditResult"];
    const spentTables = ["creditResult", "creditReservation"];

    it("tells an ended session to sign in, without reading account data", async () => {
      fake.insert("search", { ownerId: "renter", needs: {} });

      const response = await answerChat(
        makeRequest(validBody({ forwardedProps: account, ownerId: "renter" })),
      );

      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ code: "signed_out" });
      expect(callTool).not.toHaveBeenCalled();
      expect(fake.rows("creditEntry")).toEqual([]);
    });

    it("tells a visitor page to reload once there is a session", async () => {
      optionalUser.mockResolvedValue({ id: "renter" });

      const response = await answerChat(makeRequest(validBody()));

      expect(response.status).toBe(409);
      expect(accountTables.flatMap((table) => fake.rows(table))).toEqual([]);
    });

    it.each(["describe", "restore"])(
      "tells a page of another account to reload on %s, saving nothing",
      async (intent) => {
        optionalUser.mockResolvedValue({ id: "someone-else" });

        const response = await answerChat(
          makeRequest(
            validBody({
              state: shown,
              forwardedProps: { ...account, intent },
            }),
          ),
        );

        expect(response.status).toBe(409);
        expect(await response.json()).toEqual({ code: "reload" });
        expect(accountTables.flatMap((table) => fake.rows(table))).toEqual([]);
      },
    );

    it("refuses restore from a visitor", async () => {
      const response = await answerChat(
        makeRequest(
          validBody({
            state: shown,
            forwardedProps: { contract: chatContract, intent: "restore" },
          }),
        ),
      );

      expect(response.status).toBe(400);
    });

    it("refuses show without needs", async () => {
      const forwardedProps = { contract: chatContract, intent: "show" };

      const response = await answerChat(
        makeRequest(validBody({ forwardedProps })),
      );

      expect(response.status).toBe(400);
    });

    it("shows a visitor's needs without AI, a message limit or saving", async () => {
      process.env.CHAT_LIMIT_PER_MINUTE = "1";
      const show = async () =>
        readAllEvents(
          await answerChat(
            makeRequest(
              validBody({
                state: shown,
                messages: [],
                forwardedProps: { contract: chatContract, intent: "show" },
              }),
            ),
          ),
        );
      await show();

      const events = await show();

      expect(events.map(({ type }) => type)).toEqual([
        EventType.RUN_STARTED,
        EventType.STEP_STARTED,
        EventType.STATE_SNAPSHOT,
        EventType.STEP_FINISHED,
        EventType.RUN_FINISHED,
      ]);
      expect(events[2]).toMatchObject({
        snapshot: {
          result: {
            status: "selection",
            needs: shown.needs,
            homes: [{ id: "test-agency/A-1" }],
          },
        },
      });
      expect(callTool).not.toHaveBeenCalled();
      expect(accountTables.flatMap((table) => fake.rows(table))).toEqual([]);
    });

    it.each([
      ["a room search", { homeKind: "room" }, { wholeHomes: 1, districts: [] }],
      ["a whole-home search", {}, undefined],
    ])("sends the alternatives of %s", async (_, kind, alternatives) => {
      const events = await readAllEvents(
        await answerChat(
          makeRequest(
            validBody({
              state: { needs: { ...shown.needs, ...kind } },
              messages: [],
              forwardedProps: { contract: chatContract, intent: "show" },
            }),
          ),
        ),
      );

      const snapshot = events.find(
        (event) => event.type === EventType.STATE_SNAPSHOT,
      );
      const { result } = chatStateSchema.parse(snapshot?.snapshot);
      expect(result).toMatchObject({ status: "selection" });
      expect(result && "alternatives" in result).toBe(
        alternatives !== undefined,
      );
      if (alternatives) expect(result).toMatchObject({ alternatives });
    });

    it.each([
      ["describe", baseAnswer],
      ["change", lowerBudget],
    ])("writes no credits for a visitor on %s", async (intent, answer) => {
      modelSays(answer);
      const events = await readAllEvents(
        await answerChat(
          makeRequest(
            validBody({
              state: shown,
              forwardedProps: { contract: chatContract, intent, pay: true },
            }),
          ),
        ),
      );

      expect(events.at(-1)).toMatchObject({ type: EventType.RUN_FINISHED });
      expect(accountTables.flatMap((table) => fake.rows(table))).toEqual([]);
    });

    it.each([
      [
        "closes the answer",
        (_: AbortController, body: ReadableStream) => body.cancel(),
      ],
      ["drops the request", (page: AbortController) => page.abort()],
    ])(
      "charges nothing when the page %s while homes are ranked",
      async (_, leave) => {
        optionalUser.mockResolvedValue({ id: "renter" });
        const asked = Promise.withResolvers<void>();
        const homes = Promise.withResolvers<object>();
        readShared.mockImplementation(() => {
          asked.resolve();
          return homes.promise;
        });
        const page = new AbortController();
        const { body } = await answerChat(
          makeRequest(
            validBody({ forwardedProps: { ...account, pay: true } }),
            {},
            page.signal,
          ),
        );

        await asked.promise;
        await leave(page, body!);
        homes.resolve({
          listings: [sharedListing],
          extractoUnavailable: false,
        });
        await pause(0);

        expect(fake.rows("search")).toHaveLength(1);
        expect(spentTables.flatMap((table) => fake.rows(table))).toEqual([]);
        expect(await getBalance("renter")).toBe(creditsConfig().starting);
      },
    );

    it("charges the session's owner, never one from the request", async () => {
      optionalUser.mockResolvedValue({ id: "renter" });

      const events = await readAllEvents(
        await answerChat(
          makeRequest(
            validBody({
              ownerId: "someone-else",
              forwardedProps: {
                ...account,
                pay: true,
                ownerId: "someone-else",
              },
            }),
          ),
        ),
      );

      expect(events.at(-1)).toMatchObject({ type: EventType.RUN_FINISHED });
      const owners = accountTables
        .flatMap((table) => fake.rows(table))
        .map(({ ownerId }) => ownerId);
      expect(new Set(owners)).toEqual(new Set(["renter"]));
    });

    it("limits an account by its owner and charges nothing past the limit", async () => {
      optionalUser.mockResolvedValue({ id: "renter" });
      process.env.CHAT_LIMIT_PER_MINUTE = "1";
      const send = (forwardedProps: object, address: string) =>
        answerChat(
          makeRequest(validBody({ state: shown, forwardedProps }), {
            "x-vercel-forwarded-for": address,
          }),
        );
      await (await send(account, "203.0.113.10")).text();

      const limited = await send({ ...account, pay: true }, "203.0.113.11");
      expect(limited.status).toBe(429);
      expect(fake.rows("creditResult")).toEqual([]);

      const opened = await send({ ...account, intent: "show" }, "203.0.113.10");
      expect(opened.status).toBe(200);
      await opened.text();
    });
  });
});
