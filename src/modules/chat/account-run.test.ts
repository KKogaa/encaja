// @vitest-environment node
import { EventType } from "@ag-ui/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { creditsConfig } from "@/modules/credits/config";
import { getBalance, getCredits } from "@/modules/credits/data";
import { resultPrice } from "@/modules/credits/schema";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Needs } from "@/modules/needs/schema";
import { getOwnShortlist, requestFor } from "@/modules/shortlist/own-shortlist";
import { fakeDb } from "../../../tests/fake-db";
import { callsWith } from "../../../tests/tool-call";
import { accountRun } from "./account-run";
import {
  chatContract,
  chatStateSchema,
  type ChatRequest,
  type ChatState,
} from "./contract";

const fake = fakeDb();
const { callTool, readShared, readPhotos } = vi.hoisted(() => ({
  callTool: vi.fn(),
  readShared: vi.fn(),
  readPhotos: vi.fn(),
}));

vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ hasVerifiedEmail: async () => true }));
vi.mock("@/server/ai/call-tool", () => ({ callTool }));
vi.mock("@/modules/shared-listings/data", () => ({
  getActiveSharedListings: readShared,
  getExtractoPhotos: readPhotos,
}));
vi.mock("@/modules/districts/data", () => ({
  listDistricts: async () => [{ slug: "lince", name: "Lince" }],
}));
vi.mock("@/modules/exchange-rate/data", () => ({
  latestExchangeRate: async () => null,
}));

const owner = "renter";
const starting = creditsConfig().starting;
const includedChanges = creditsConfig().refinements.shortlist;

function modelSays(answer: object | null) {
  callTool.mockImplementation(callsWith(answer));
}

function modelFails() {
  callTool.mockRejectedValue(new Error("down"));
}

function needsUpTo(maxMonthly: number): Needs {
  return {
    budget: { maxMonthly, currency: "PEN", priority: "must" },
    districts: { slugs: ["lince"], priority: "must" },
  };
}

function reading(maxMonthly: number | null) {
  return {
    question: null,
    budget: maxMonthly && { maxMonthly, currency: "PEN", priority: "must" },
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
}

const cheaper = {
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
const sameAsBefore = { ...cheaper, changes: [] };
const unclearChange = { ...sameAsBefore, question: "¿Más barato?" };

function share(
  amount: number,
  extractoUnavailable = false,
  sourceId = "test-agency",
) {
  readShared.mockResolvedValue({
    listings: [
      {
        sourceId,
        code: "A",
        facts: {
          ...nothingStated,
          rent: { amount, currency: "PEN" },
          maintenance: "included",
          district: "Lince",
        },
        url: null,
        source: { name: "Inmobiliaria de Prueba" },
        lastSeenAt: null,
      },
    ],
    extractoUnavailable,
  });
}

function savedNeeds() {
  return fake.rows("search")[0]?.needs as Needs;
}

function save(needs: Needs) {
  fake.insert("search", { ownerId: owner, needs });
}

async function run(
  props: Partial<ChatRequest["forwardedProps"]>,
  { needs, signal }: { needs?: Needs; signal?: AbortSignal } = {},
) {
  const request: ChatRequest = {
    threadId: "thread-1",
    runId: "run-1",
    messages: [],
    state: { needs },
    forwardedProps: {
      contract: chatContract,
      account: "account-mark",
      ...props,
    },
  };
  const events = [];
  for await (const event of accountRun(
    owner,
    request,
    "un depa en Lince",
    signal ?? new AbortController().signal,
  ))
    events.push(event);
  const states: ChatState[] = events
    .filter((event) => event.type === EventType.STATE_SNAPSHOT)
    .map(({ snapshot }) =>
      chatStateSchema.parse(JSON.parse(JSON.stringify(snapshot))),
    );
  return { events, last: events.at(-1), states, state: states.at(-1) };
}

async function ledger() {
  const entries = fake.rows("creditEntry");
  return {
    charges: entries
      .filter(({ key }) => key !== "starting")
      .map(({ ownerId, amount }) => ({ ownerId, amount })),
    results: fake.rows("creditResult").map(({ ownerId, entryId }) => ({
      ownerId,
      charge: entries.find(({ id }) => id === entryId)?.key,
    })),
    reservations: fake.rows("creditReservation"),
    balance: await getBalance(owner),
  };
}

const untouched = {
  charges: [],
  results: [],
  reservations: [],
  balance: starting,
};

function keyFor(needs: Needs) {
  return `shortlist:${requestFor(needs)}`;
}

function ledgerWith(charges: { needs: Needs; results: number }[]) {
  return {
    charges: charges.map(() => ({ ownerId: owner, amount: -resultPrice })),
    results: charges.flatMap(({ needs, results }) =>
      Array(results).fill({ ownerId: owner, charge: keyFor(needs) }),
    ),
    reservations: [],
    balance: starting - charges.length * resultPrice,
  };
}

const firstList = { needs: needsUpTo(2500), results: 1 };

function holdHomes() {
  const asked = Promise.withResolvers<void>();
  const held = Promise.withResolvers<void>();
  const answer = readShared.getMockImplementation()!;
  readShared.mockImplementation(async () => {
    asked.resolve();
    await held.promise;
    return answer();
  });
  return { asked: asked.promise, release: held.resolve };
}

async function spend(times: number) {
  for (const step of Array(times).keys()) {
    fake.insert("creditEntry", {
      ownerId: owner,
      key: `shortlist:spent-${step}`,
      amount: -1,
    });
  }
}

async function included() {
  return (await getCredits(owner, "shortlist")).freeRefinements;
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  fake.reset();
  callTool.mockReset();
  modelSays(reading(2500));
  readShared.mockReset();
  share(2000);
});

describe("accountRun", () => {
  it("charges once for the homes it shows and says so", async () => {
    const { state, states, last } = await run({ pay: true });

    expect(states[0]?.credits).toMatchObject({
      balance: 3,
      freeRefinements: 0,
    });
    expect(state).toMatchObject({
      result: {
        status: "shortlist",
        needs: needsUpTo(2500),
        shortlist: { result: { status: "ranked" } },
        charge: "credit",
      },
      credits: { balance: 2, freeRefinements: 3, refinementsPerCredit: 3 },
    });
    expect(last).toMatchObject({ type: EventType.RUN_FINISHED });
    expect(fake.rows("search")).toMatchObject([
      { ownerId: owner, needs: needsUpTo(2500) },
    ]);
    expect(await ledger()).toEqual(ledgerWith([firstList]));
  });

  it("links the included changes to the first charge, then charges again", async () => {
    share(500);
    await run({ pay: true });
    modelSays(cheaper);

    for (const change of Array(includedChanges).keys()) {
      const { state } = await run({ intent: "change", pay: true });
      expect(state?.result).toMatchObject({ charge: "refinement" });
      expect(await ledger()).toEqual(
        ledgerWith([{ ...firstList, results: change + 2 }]),
      );
    }

    const { state } = await run({ intent: "change", pay: true });
    expect(state?.result).toMatchObject({ charge: "credit" });
    expect(await ledger()).toEqual(
      ledgerWith([
        { ...firstList, results: includedChanges + 1 },
        { needs: savedNeeds(), results: 1 },
      ]),
    );
  });

  it("doesn't charge again for the same needs", async () => {
    await run({ pay: true });
    const { state } = await run({ pay: true });

    expect(state?.result).toMatchObject({ status: "shortlist" });
    expect(state?.result).not.toHaveProperty("charge");
    expect(await ledger()).toEqual(ledgerWith([firstList]));
    expect(await included()).toBe(includedChanges);
  });

  it("reopens a paid list for free, in the chat and on its own page", async () => {
    const { state: paid } = await run({ pay: true });

    const { state } = await run(
      { intent: "show", pay: true },
      { needs: firstList.needs },
    );
    const page = await getOwnShortlist(owner);

    expect(state?.result).toMatchObject({ status: "shortlist" });
    expect(state?.result).not.toHaveProperty("charge");
    expect(paid?.result).toMatchObject({ shortlist: page.shortlist });
    expect(await ledger()).toEqual(ledgerWith([firstList]));
    expect(await included()).toBe(includedChanges);
  });

  it("shows the first photo on the page and keeps it from the model", async () => {
    share(2000, false, "extracto");
    readPhotos.mockResolvedValue({
      status: "read",
      photos: [{ code: "A", position: 1, id: "0123456789abcdef" }],
    });

    const { state, events } = await run({ pay: true });

    expect(state?.result).toMatchObject({
      shortlist: {
        result: {
          matches: [
            {
              listing: {
                photos: { first: "/fotos/A/0123456789abcdef", total: 1 },
              },
            },
          ],
        },
      },
    });
    const answers = events.filter(
      ({ type }) => type === EventType.TOOL_CALL_RESULT,
    );
    expect(answers).toHaveLength(1);
    expect(JSON.stringify([answers, callTool.mock.calls])).not.toContain(
      "fotos",
    );
    expect(await ledger()).toEqual(ledgerWith([firstList]));
  });

  it("uses an included change only when new homes show", async () => {
    await run({ pay: true });
    modelSays(cheaper);

    share(9000);
    const { state: nothing } = await run({ intent: "change" });
    expect(nothing?.result).toMatchObject({ status: "nothing" });
    expect(await included()).toBe(3);

    share(2000);
    const { state } = await run({ intent: "change" });
    expect(state?.result).toMatchObject({ charge: "refinement" });
    expect(await included()).toBe(2);
    expect(await getBalance(owner)).toBe(2);
  });

  it("changes the needs stored in the account, not the ones sent", async () => {
    save(needsUpTo(2500));
    modelSays(cheaper);

    const { state } = await run(
      { intent: "change", pay: true },
      { needs: needsUpTo(9000) },
    );

    expect(state?.result).toMatchObject({ needs: needsUpTo(2250) });
  });

  it.each([
    ["a question", () => modelSays(reading(null))],
    ["a failed reading", modelFails],
    ["nothing that fits", () => share(9000)],
    ["unreadable shared homes", () => share(2000, true)],
    [
      "a failed search",
      () => readShared.mockRejectedValue(new Error("database down")),
    ],
  ])("charges nothing for %s", async (_, prepare) => {
    prepare();

    const { state } = await run({ pay: true });

    expect(state?.result?.status).not.toBe("shortlist");
    expect(await ledger()).toEqual(untouched);
  });

  it.each([
    ["changes nothing", sameAsBefore],
    ["needs a question", unclearChange],
  ])("charges nothing for a change that %s", async (_, answer) => {
    save(needsUpTo(2500));
    modelSays(answer);

    const { state } = await run({ intent: "change", pay: true });

    expect(state?.result?.status).not.toBe("shortlist");
    expect(readShared).not.toHaveBeenCalled();
    expect(await ledger()).toEqual(untouched);
  });

  it("charges nothing and sends no homes when the page didn't show a price", async () => {
    const { state } = await run({ pay: false });

    expect(state?.result).toEqual({
      status: "refused",
      needs: needsUpTo(2500),
      reason: "needs_credit",
    });
    expect(state?.credits).toMatchObject({ balance: starting });
    expect(await ledger()).toEqual(untouched);

    const { state: shown } = await run(
      { intent: "show", pay: true },
      { needs: needsUpTo(2500) },
    );
    expect(shown?.result).toMatchObject({ charge: "credit" });
    expect(await ledger()).toEqual(ledgerWith([firstList]));
    expect(callTool).toHaveBeenCalledTimes(1);
  });

  it("sends no homes and never takes the balance below zero", async () => {
    await getBalance(owner);
    await spend(starting);
    const before = await ledger();

    const { state, events } = await run({ pay: true });

    expect(state?.result).toEqual({
      status: "refused",
      needs: needsUpTo(2500),
      reason: "no_credits",
    });
    expect(state?.credits?.balance).toBe(0);
    expect(await ledger()).toEqual(before);
    expect(before).toMatchObject({ balance: 0, results: [] });
    expect(JSON.stringify(events)).not.toMatch(
      /test-agency|Inmobiliaria de Prueba/,
    );
  });

  it("saves the needs but doesn't charge once the page is gone", async () => {
    const gone = new AbortController();
    gone.abort();

    await run({ pay: true }, { signal: gone.signal });

    expect(fake.rows("search")).toHaveLength(1);
    expect(await ledger()).toEqual(untouched);
  });

  it.each([
    ["a first list", "describe" as const, async () => {}, untouched],
    [
      "an included change",
      "change" as const,
      async () => {
        await run({ pay: true });
        modelSays(cheaper);
      },
      ledgerWith([firstList]),
    ],
  ])(
    "charges nothing for %s when the page closes while homes are ranked",
    async (_, intent, prepare, expected) => {
      await prepare();
      const page = new AbortController();
      const homes = holdHomes();

      const running = run({ intent, pay: true }, { signal: page.signal });
      await homes.asked;
      page.abort();
      homes.release();
      const { state } = await running;

      expect(state).not.toHaveProperty("result");
      expect(fake.rows("search")).toHaveLength(1);
      expect(await ledger()).toEqual(expected);
      expect(console.error).not.toHaveBeenCalled();
    },
  );

  it("logs a real failure even when the page has closed", async () => {
    const page = new AbortController();
    const asked = Promise.withResolvers<void>();
    const homes = Promise.withResolvers<never>();
    readShared.mockImplementation(() => {
      asked.resolve();
      return homes.promise;
    });

    const running = run({ pay: true }, { signal: page.signal });
    await asked.promise;
    page.abort();
    homes.reject(new Error("down"));
    await running;

    expect(console.error).toHaveBeenCalledWith("Chat opening failed", "Error");
    expect(await ledger()).toEqual(untouched);
  });

  it.each([
    ["the page had none", undefined],
    ["the page had others", needsUpTo(2500)],
  ])(
    "on a retry, shows needs saved meanwhile without charging, when %s",
    async (_, needs) => {
      save(needsUpTo(2250));

      const { state } = await run(
        { intent: "change", pay: true, retry: true },
        { needs },
      );

      expect(callTool).not.toHaveBeenCalled();
      expect(state).toMatchObject({
        understood: { draft: needsUpTo(2250) },
        result: {
          status: "refused",
          needs: needsUpTo(2250),
          reason: "needs_credit",
        },
      });
      expect(await getBalance(owner)).toBe(3);
      expect(fake.rows("creditResult")).toEqual([]);
    },
  );

  it("opens for free the homes that were charged but never arrived", async () => {
    const { state: lost } = await run({ pay: true });
    const homes = { ...lost?.result, charge: undefined };

    const { state: retried } = await run({ pay: true, retry: true });
    const { state: shown } = await run(
      { intent: "show", pay: true },
      { needs: firstList.needs },
    );

    expect(callTool).toHaveBeenCalledTimes(1);
    expect(lost?.result).toMatchObject({ charge: "credit" });
    expect(retried?.result).toEqual(homes);
    expect(shown?.result).toEqual(homes);
    expect(await ledger()).toEqual(ledgerWith([firstList]));
  });

  it("reads again when the first try saved nothing", async () => {
    save(needsUpTo(2500));
    modelSays(cheaper);

    const { state } = await run(
      { intent: "change", pay: true, retry: true },
      { needs: needsUpTo(2500) },
    );

    expect(state?.result).toMatchObject({ needs: needsUpTo(2250) });
  });

  it("goes back to the earlier needs without opening homes or using an included change", async () => {
    await run({ pay: true });
    modelSays(cheaper);
    await run({ intent: "change" });

    const { state, last } = await run(
      { intent: "restore", pay: true },
      { needs: needsUpTo(3000) },
    );

    expect(state).toEqual({
      credits: expect.objectContaining({ balance: 2, freeRefinements: 2 }),
    });
    expect(last).toMatchObject({ type: EventType.RUN_FINISHED });
    expect(fake.rows("search")).toMatchObject([{ needs: needsUpTo(3000) }]);
    expect(await getBalance(owner)).toBe(2);
    expect(await included()).toBe(2);
  });

  it.each([
    ["a credit", async () => {}, 3, 0],
    ["an included change", async () => void (await run({ pay: true })), 2, 3],
  ])(
    "doesn't use %s for needs that the page didn't show",
    async (_, prepare, balance, changes) => {
      await prepare();
      await run({ intent: "restore" }, { needs: needsUpTo(2250) });

      const { state } = await run(
        { intent: "show", pay: true },
        { needs: needsUpTo(2500) },
      );

      expect(state).toMatchObject({
        understood: { draft: needsUpTo(2250) },
        result: {
          status: "refused",
          needs: needsUpTo(2250),
          reason: "needs_credit",
        },
        credits: { balance, freeRefinements: changes },
      });
      expect(await getBalance(owner)).toBe(balance);
      expect(await included()).toBe(changes);
    },
  );

  it("opens needs changed elsewhere when they are already paid for", async () => {
    await run({ pay: true });

    const { state } = await run({ intent: "show" }, { needs: needsUpTo(9000) });

    expect(state?.result).toMatchObject({
      status: "shortlist",
      needs: needsUpTo(2500),
    });
    expect(state?.result).not.toHaveProperty("charge");
  });
});
