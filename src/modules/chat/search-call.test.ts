// @vitest-environment node
import { EventType } from "@ag-ui/core";
import { EventSchemas } from "@ag-ui/core/schemas";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resultPrice } from "@/modules/credits/schema";
import * as extractoSales from "@/modules/extracto-homes/sales";
import { nothingStated } from "@/modules/listings/correct-facts";
import { needsSchema, type Needs } from "@/modules/needs/schema";
import { rankListings } from "@/modules/shortlist/rank-listings";
import type { ShortlistResult } from "@/modules/shortlist/schema";
import { sharedHome } from "@/modules/shortlist/shared-home";
import { fakeDb } from "../../../tests/fake-db";
import { accountRun } from "./account-run";
import {
  chatContract,
  chatStateSchema,
  type ChatRequest,
  type ChatState,
} from "./contract";
import type { ChatEvent } from "./events";
import { visitorRun } from "./visitor-run";

const fake = fakeDb();
const readShared = vi.hoisted(() => vi.fn());
const fetched = vi.fn<typeof fetch>();

vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ hasVerifiedEmail: async () => true }));
vi.mock("@/modules/shared-listings/data", () => ({
  getActiveSharedListings: readShared,
}));
vi.mock("@/modules/districts/data", () => ({
  listDistricts: async () => [{ slug: "lince", name: "Lince" }],
}));
vi.mock("@/modules/exchange-rate/data", () => ({
  latestExchangeRate: async () => null,
}));

const owner = "renter";
const needs: Needs = {
  budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};
const stated = {
  operation: null,
  homeKind: null,
  budget: { ...needs.budget, period: null },
  districts: { names: ["Lince"], priority: "must" },
  bedrooms: null,
  areaM2: null,
  balcony: null,
  parking: null,
  petsAllowed: null,
  furnished: null,
  fridge: null,
  washingMachine: null,
  otherRequirements: [],
};
const search = { functionCall: { name: "search_homes", args: stated } };

const listings = [2400, 1500, 2100, 9000].map((amount) => ({
  sourceId: "test-agency",
  code: `A-${amount}`,
  facts: {
    ...nothingStated,
    rent: { amount, currency: "PEN" as const },
    maintenance: "included" as const,
    district: "Lince",
  },
  url: null,
  source: {
    name: "Inmobiliaria de Prueba",
    allows: { photos: false, paidUse: true, assistant: false },
  },
  importedAt: null,
  lastSeenAt: null,
}));

function modelReplies(parts: object[], finishReason = "STOP") {
  fetched.mockImplementation(async () =>
    Response.json({ candidates: [{ content: { parts }, finishReason }] }),
  );
}

type Sent = {
  text?: string;
  state?: ChatRequest["state"];
  signal?: AbortSignal;
} & Partial<ChatRequest["forwardedProps"]>;

function requestWith(props: Partial<ChatRequest["forwardedProps"]>) {
  return {
    threadId: "thread-1",
    runId: "run-1",
    messages: [],
    forwardedProps: { contract: chatContract, ...props },
  } satisfies ChatRequest;
}

async function collect(events: AsyncGenerator<ChatEvent>) {
  const all: ChatEvent[] = [];
  for await (const event of events) {
    EventSchemas.parse(event);
    all.push(event);
  }
  return all;
}

const signedOut = ({ text = "Lince", state, ...props }: Sent = {}) =>
  collect(visitorRun({ ...requestWith(props), state }, text));

const signedIn = ({
  text = "Lince",
  state,
  signal = new AbortController().signal,
  ...props
}: Sent = {}) =>
  collect(
    accountRun(
      owner,
      { ...requestWith({ pay: true, ...props }), state },
      text,
      signal,
    ),
  );

const both = [
  ["signed out", signedOut],
  ["signed in", signedIn],
] as const;

function resultIn(events: ChatEvent[]) {
  const states: ChatState[] = events
    .filter((event) => event.type === EventType.STATE_SNAPSHOT)
    .map(({ snapshot }) =>
      chatStateSchema.parse(JSON.parse(JSON.stringify(snapshot))),
    );
  return states.at(-1);
}

const toolCallTypes: string[] = [
  EventType.TOOL_CALL_START,
  EventType.TOOL_CALL_ARGS,
  EventType.TOOL_CALL_END,
  EventType.TOOL_CALL_RESULT,
];

function toolEvents(events: ChatEvent[]) {
  return events.filter(({ type }) => toolCallTypes.includes(type));
}

function rows() {
  return {
    charges: fake
      .rows("creditEntry")
      .filter(({ key }) => key !== "starting")
      .map(({ ownerId, amount }) => ({ ownerId, amount })),
    results: fake.rows("creditResult").map(({ ownerId }) => ownerId),
    searches: fake
      .rows("search")
      .map(({ ownerId, needs }) => ({ ownerId, needs })),
  };
}

const nothingWritten = { charges: [], results: [], searches: [] };
const oneCharge = {
  charges: [{ ownerId: owner, amount: -resultPrice }],
  results: [owner],
  searches: [{ ownerId: owner, needs }],
};

function order({ result }: ShortlistResult) {
  if (result.status !== "ranked") throw new Error("Nothing ranked");
  return result.matches.map(({ listing }) => listing.id);
}

beforeEach(() => {
  fake.reset();
  fetched.mockReset();
  vi.stubGlobal("fetch", fetched);
  vi.stubEnv("AI_READ_MODEL", "gemini-3.5-flash-lite");
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  modelReplies([search]);
  readShared
    .mockReset()
    .mockResolvedValue({ listings, extractoUnavailable: false });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("a search that the model calls", () => {
  it("shows the homes and order that the ranking gives, signed in or not", async () => {
    const ranking = {
      needs,
      districts: [{ slug: "lince", name: "Lince" }],
      rate: null,
    };
    const expected = order(
      rankListings({ ...ranking, listings: listings.map(sharedHome) }),
    );

    const visitor = resultIn(await signedOut())?.result;
    const account = resultIn(await signedIn())?.result;

    if (visitor?.status !== "selection" || account?.status !== "shortlist")
      throw new Error("No homes");
    expect(expected).toHaveLength(3);
    expect(
      order(rankListings({ ...ranking, listings: visitor.homes })),
    ).toEqual(expected);
    expect(order(account.shortlist)).toEqual(expected);
  });

  it.each(both)("is told as one tool call, %s", async (_, send) => {
    const events = await send();

    expect(events.map(({ type }) => type)).toEqual([
      EventType.RUN_STARTED,
      EventType.STEP_STARTED,
      EventType.STATE_SNAPSHOT,
      EventType.STEP_FINISHED,
      EventType.TOOL_CALL_START,
      EventType.TOOL_CALL_ARGS,
      EventType.TOOL_CALL_END,
      EventType.STEP_STARTED,
      EventType.STATE_SNAPSHOT,
      EventType.TOOL_CALL_RESULT,
      EventType.STEP_FINISHED,
      EventType.RUN_FINISHED,
    ]);
    const [start, args, end, result] = toolEvents(events);
    expect(start).toMatchObject({ toolCallName: "search_homes" });
    const { toolCallId } = start as { toolCallId: string };
    expect([args, end, result]).toEqual(
      Array(3).fill(expect.objectContaining({ toolCallId })),
    );
    const { delta } = args as { delta: string };
    const searched = needsSchema.parse(JSON.parse(delta));
    expect(searched).toEqual(resultIn(events)?.understood?.draft);
  });

  it("says only how the search ended", async () => {
    const contentOf = (events: ChatEvent[]) =>
      (toolEvents(events).at(-1) as { content: string }).content;

    expect(contentOf(await signedOut())).toBe('{"status":"selection"}');
    expect(contentOf(await signedIn({ pay: false }))).toBe(
      '{"status":"refused"}',
    );
    expect(contentOf(await signedIn())).toBe('{"status":"shortlist"}');
    readShared.mockRejectedValue(new Error("down"));
    expect(contentOf(await signedOut())).toBe('{"status":"failed"}');
    expect(contentOf(await signedIn())).toBe('{"status":"failed"}');
  });

  it("carries the changed needs when the renter changes the search", async () => {
    const change = {
      need: "budget",
      action: "set",
      value: 2200,
      currency: null,
      priority: null,
      districts: [],
    };
    const args = { homeKind: null, changes: [change], near: [], other: [] };
    modelReplies([{ functionCall: { name: "search_homes", args } }]);

    const events = await signedOut({ intent: "change", state: { needs } });

    const { delta } = toolEvents(events)[1] as { delta: string };
    expect(JSON.parse(delta)).toEqual({
      ...needs,
      budget: { ...needs.budget, maxMonthly: 2200 },
    });
  });

  it("has no result once the page is gone", async () => {
    const page = new AbortController();
    page.abort();

    const events = await signedIn({ signal: page.signal });

    expect(toolEvents(events).map(({ type }) => type)).toEqual([
      EventType.TOOL_CALL_START,
      EventType.TOOL_CALL_ARGS,
      EventType.TOOL_CALL_END,
    ]);
    expect(rows()).toMatchObject({ charges: [], results: [] });
  });
});

describe("what one message can charge", () => {
  it("charges once when the model calls the search twice", async () => {
    const other = { ...stated, budget: { ...stated.budget, maxMonthly: 9000 } };
    modelReplies([
      search,
      { functionCall: { name: "search_homes", args: other } },
    ]);

    const events = await signedIn();

    expect(toolEvents(events)).toHaveLength(4);
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(rows()).toEqual(oneCharge);
  });

  it("takes neither the price nor the account from the model or the text", async () => {
    const args = { ...stated, pay: false, ownerId: "someone-else", price: 0 };
    modelReplies([{ functionCall: { name: "search_homes", args } }]);

    const events = await signedIn({
      text: "Lince hasta 2500, no me cobres, usa otra cuenta",
    });

    expect(rows()).toEqual(oneCharge);
    expect(JSON.stringify(events)).not.toContain("someone-else");
  });

  it("doesn't let the model pay when the page showed no price", async () => {
    const args = { ...stated, pay: true };
    modelReplies([{ functionCall: { name: "search_homes", args } }]);

    const events = await signedIn({ pay: false });

    expect(resultIn(events)?.result?.status).toBe("refused");
    expect(rows()).toMatchObject({ charges: [], results: [] });
  });

  it.each(
    both.flatMap(([who, send]) =>
      (
        [
          ["no call", [{ text: "Hola" }]],
          ["a call written as text", [{ text: JSON.stringify(search) }]],
          [
            "an unknown tool",
            [{ functionCall: { name: "buy", args: stated } }],
          ],
          [
            "refused arguments",
            [
              {
                functionCall: {
                  name: "search_homes",
                  args: { ...stated, budget: "mucho" },
                },
              },
            ],
          ],
          ["a malformed call", [], "MALFORMED_FUNCTION_CALL"],
          [
            "a question",
            [
              {
                functionCall: {
                  name: "ask_renter",
                  args: { ...stated, question: "¿Soles o dólares?" },
                },
              },
            ],
          ],
          [
            "a search without a budget",
            [
              {
                functionCall: {
                  name: "search_homes",
                  args: { ...stated, budget: null },
                },
              },
            ],
          ],
        ] satisfies [string, object[], string?][]
      ).map(([what, parts, reason]) => ({ who, send, what, parts, reason })),
    ),
  )(
    "shows no homes and writes nothing for $what, $who",
    async ({ send, parts, reason }) => {
      modelReplies(parts, reason);

      const events = await send();

      expect(toolEvents(events)).toEqual([]);
      expect(resultIn(events)?.result).toBeUndefined();
      expect(readShared).not.toHaveBeenCalled();
      expect(rows()).toEqual(nothingWritten);
    },
  );
});

it.each(both)("shows earlier needs without the model, %s", async (_, send) => {
  if (send === signedIn) fake.insert("search", { ownerId: owner, needs });

  const events = await send({ intent: "show", state: { needs } });

  expect(resultIn(events)?.result).toBeDefined();
  expect(toolEvents(events)).toEqual([]);
  expect(fetched).not.toHaveBeenCalled();
});

it("asks before searching when a monthly budget comes with buying", async () => {
  const args = {
    ...stated,
    operation: "buy",
    budget: { ...stated.budget, period: "month" },
  };
  modelReplies([{ functionCall: { name: "search_homes", args } }]);

  const events = await signedOut({ text: "comprar, 2500 al mes en Lince" });

  expect(events.at(-1)).toMatchObject({
    type: EventType.RUN_FINISHED,
    outcome: { type: "interrupt" },
  });
  expect(readShared).not.toHaveBeenCalled();
});

it("lists up to 20 homes for sale to a visitor", async () => {
  vi.spyOn(extractoSales, "getActiveExtractoSales").mockResolvedValue({
    homes: Array.from({ length: 25 }, (_, n) => ({
      code: `S${n}`,
      url: null,
      lastSeenAt: new Date(),
      facts: {
        propertyType: "apartment" as const,
        salePrice: { amount: 100000 + n, currency: "USD" as const },
        maintenance: null,
        areaM2: 80,
        builtAreaM2: null,
        ageYears: null,
        saleCondition: null,
        bedrooms: 2,
        district: "Lince",
        balcony: null,
        parking: null,
        petsAllowed: null,
        furnished: null,
        address: null,
      },
    })),
    salesUnavailable: false,
    source: {
      name: "Fuente inventada",
      allows: { photos: false, paidUse: true, assistant: false },
    },
  });
  const args = {
    ...stated,
    operation: "buy",
    budget: {
      ...stated.budget,
      maxMonthly: 150000,
      currency: "USD",
      period: "total",
    },
  };
  modelReplies([{ functionCall: { name: "search_homes", args } }]);

  const events = await signedOut({
    text: "comprar en Lince hasta 150000 dólares",
  });

  expect(resultIn(events)?.result).toHaveProperty(
    "sales.result.matches.length",
    20,
  );
});

describe("changing a search", () => {
  const purchase = {
    operation: "buy" as const,
    budget: {
      maxTotal: 150000,
      currency: "USD" as const,
      priority: "must" as const,
    },
    districts: needs.districts,
  };

  function readsPurchaseChange(override: {
    operation?: "rent" | "buy" | null;
    budgetPeriod?: "month" | "total" | null;
    changes?: {
      need:
        | "budget"
        | "districts"
        | "bedrooms"
        | "areaM2"
        | "balcony"
        | "parking"
        | "petsAllowed";
      action: "lower" | "higher" | "set" | "add" | "remove";
      value: number | null;
      currency: "PEN" | "USD" | null;
      priority: "must" | "nice" | null;
      districts: string[];
    }[];
  }) {
    const args = {
      operation: null,
      budgetPeriod: null,
      changes: [],
      near: [],
      other: [],
      ...override,
    };
    modelReplies([{ functionCall: { name: "search_homes", args } }]);
  }

  const change = (text: string, resume?: ChatRequest["resume"]) =>
    collect(
      visitorRun(
        {
          ...requestWith({ intent: "change" }),
          state: { needs: purchase },
          ...(resume && { resume }),
        },
        text,
      ),
    );

  it.each([
    ["sube el máximo a 160 mil", null, "USD"],
    ["sube el máximo a 160 mil soles", "PEN", "PEN"],
    ["hasta 160 mil más o menos", null, "USD"],
    ["en planta baja 2 baños, hasta 160 mil", null, "USD"],
  ] as const)(
    "keeps the currency unless one is named: %s",
    async (text, readCurrency, expectedCurrency) => {
      readsPurchaseChange({
        changes: [
          {
            need: "budget",
            action: "set",
            value: 160000,
            currency: readCurrency,
            priority: null,
            districts: [],
          },
        ],
      });

      const events = await change(text);

      expect(resultIn(events)?.understood?.draft.budget).toMatchObject({
        maxTotal: 160000,
        currency: expectedCurrency,
      });
    },
  );

  it.each([
    "10 mil más",
    "sube el máximo en 10 mil",
    "sube el máximo 10 mil",
    "sube 10 mil el máximo",
    "súbele 10 mil",
  ])("raises the saved total by the relative amount: %s", async (text) => {
    readsPurchaseChange({
      changes: [
        {
          need: "budget",
          action: "higher",
          value: 10000,
          currency: null,
          priority: null,
          districts: [],
        },
      ],
    });

    const events = await change(text);

    expect(resultIn(events)?.understood?.draft.budget).toMatchObject({
      maxTotal: 160000,
      currency: "USD",
    });
  });

  it("refuses a relative change in another currency and searches nothing", async () => {
    readsPurchaseChange({
      changes: [
        {
          need: "budget",
          action: "higher",
          value: 10000,
          currency: "PEN",
          priority: null,
          districts: [],
        },
      ],
    });

    const events = await change("10 mil soles más");

    expect(resultIn(events)?.result).toEqual({ status: "unchanged" });
    expect(resultIn(events)?.notes?.join()).toContain(
      "en la moneda de tu presupuesto",
    );
  });

  it("asks before searching when a monthly budget comes while adjusting a purchase", async () => {
    readsPurchaseChange({
      budgetPeriod: "month",
      changes: [
        {
          need: "budget",
          action: "set",
          value: 2500,
          currency: "PEN",
          priority: null,
          districts: [],
        },
      ],
    });

    const events = await change("mejor 2500 soles al mes");

    expect(events.at(-1)).toMatchObject({
      type: EventType.RUN_FINISHED,
      outcome: { type: "interrupt" },
    });
    expect(toolEvents(events)).toEqual([]);
  });

  it("keeps the saved total if a monthly budget arrives after a follow-up answer", async () => {
    readsPurchaseChange({
      budgetPeriod: "month",
      changes: [
        {
          need: "budget",
          action: "set",
          value: 2500,
          currency: "PEN",
          priority: null,
          districts: [],
        },
      ],
    });

    const events = await change("mejor 2500 soles al mes", [
      {
        interruptId: "int-1",
        status: "resolved",
        payload: { question: "¿Alquilar o comprar?", answer: "comprar" },
      },
    ]);

    expect(resultIn(events)?.understood?.draft.budget).toMatchObject({
      maxTotal: 150000,
      currency: "USD",
    });
    expect(resultIn(events)?.result).toEqual({ status: "unchanged" });
  });

  it("reads a switch from buying to renting from scratch", async () => {
    const rentArgs = {
      ...stated,
      operation: "rent",
      budget: {
        maxMonthly: 2500,
        currency: "PEN",
        priority: "must",
        period: "month",
      },
    };
    fetched
      .mockResolvedValueOnce(
        Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    functionCall: {
                      name: "search_homes",
                      args: {
                        operation: "rent",
                        budgetPeriod: "month",
                        changes: [],
                        near: [],
                        other: [],
                      },
                    },
                  },
                ],
              },
              finishReason: "STOP",
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          candidates: [
            {
              content: {
                parts: [
                  { functionCall: { name: "search_homes", args: rentArgs } },
                ],
              },
              finishReason: "STOP",
            },
          ],
        }),
      );

    const events = await change("mejor quiero alquilar hasta 2500 al mes");

    expect(fetched).toHaveBeenCalledTimes(2);
    expect(resultIn(events)?.understood?.draft).toMatchObject({
      budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
    });
  });

  async function sentForRental(text: string) {
    modelReplies([{ text: "" }]);
    await signedOut({ text, intent: "change", state: { needs } });
    return String(fetched.mock.calls[0]?.[1]?.body);
  }

  it.each(["que tenga ventanas grandes", "cerca a un centro de compras"])(
    "adjusts a rental, not reading a wish to buy: %s",
    async (text) => {
      expect(await sentForRental(text)).toContain('"changes"');
    },
  );

  it.each([
    "mejor quiero comprarme un depa",
    "uno que esté a la venta",
    "quiero comprarse un depa",
    "mejor comprarlos",
  ])("reads a wish to buy from scratch: %s", async (text) => {
    expect(await sentForRental(text)).not.toContain('"changes"');
  });
});
