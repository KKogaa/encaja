// @vitest-environment node
import { EventType } from "@ag-ui/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getBalance, getCredits } from "@/modules/credits/data";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Needs } from "@/modules/needs/schema";
import { fakeDb } from "../../../tests/fake-db";
import { accountRun } from "./account-run";
import {
  chatContract,
  chatStateSchema,
  type ChatRequest,
  type ChatState,
} from "./contract";

const fake = fakeDb();
const { askModel, readShared } = vi.hoisted(() => ({
  askModel: vi.fn(),
  readShared: vi.fn(),
}));

vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ hasVerifiedEmail: async () => true }));
vi.mock("@/server/ai/ask-model", () => ({ askModel }));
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

function share(amount: number, extractoUnavailable = false) {
  readShared.mockResolvedValue({
    listings: [
      {
        sourceId: "test-agency",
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
  return { last: events.at(-1), states, state: states.at(-1) };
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
  askModel.mockReset().mockResolvedValue(reading(2500));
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
  });

  it("doesn't charge again for the same needs", async () => {
    await run({ pay: true });
    const { state } = await run({ pay: true });

    expect(state?.result).toMatchObject({ status: "shortlist" });
    expect(state?.result).not.toHaveProperty("charge");
    expect(await getBalance(owner)).toBe(2);
    expect(await included()).toBe(3);
  });

  it("uses an included change only when new homes show", async () => {
    await run({ pay: true });
    askModel.mockResolvedValue(cheaper);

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
    askModel.mockResolvedValue(cheaper);

    const { state } = await run(
      { intent: "change", pay: true },
      { needs: needsUpTo(9000) },
    );

    expect(state?.result).toMatchObject({ needs: needsUpTo(2250) });
  });

  it.each([
    ["a question", () => askModel.mockResolvedValue(reading(null))],
    ["a failed reading", () => askModel.mockRejectedValue(new Error("down"))],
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
    expect(await getBalance(owner)).toBe(3);
    expect(fake.rows("creditResult")).toEqual([]);
  });

  it("charges nothing and sends no homes when the page didn't show a price", async () => {
    const { state } = await run({ pay: false });

    expect(state?.result).toEqual({
      status: "refused",
      needs: needsUpTo(2500),
      reason: "needs_credit",
    });
    expect(await getBalance(owner)).toBe(3);

    const { state: shown } = await run(
      { intent: "show", pay: true },
      { needs: needsUpTo(2500) },
    );
    expect(shown?.result).toMatchObject({ charge: "credit" });
    expect(askModel).toHaveBeenCalledTimes(1);
  });

  it("never takes the balance below zero", async () => {
    await getBalance(owner);
    await spend(3);

    const { state } = await run({ pay: true });

    expect(state?.result).toEqual({
      status: "refused",
      needs: needsUpTo(2500),
      reason: "no_credits",
    });
    expect(state?.credits?.balance).toBe(0);
    expect(await getBalance(owner)).toBe(0);
  });

  it("saves the needs but doesn't charge once the page is gone", async () => {
    const gone = new AbortController();
    gone.abort();

    await run({ pay: true }, { signal: gone.signal });

    expect(fake.rows("search")).toHaveLength(1);
    expect(await getBalance(owner)).toBe(3);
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

      expect(askModel).not.toHaveBeenCalled();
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

  it("on a retry, opens for free the homes that the first try charged", async () => {
    await run({ pay: true });

    const { state } = await run({ pay: true, retry: true });

    expect(askModel).toHaveBeenCalledTimes(1);
    expect(state?.result).toMatchObject({
      status: "shortlist",
      needs: needsUpTo(2500),
    });
    expect(state?.result).not.toHaveProperty("charge");
    expect(await getBalance(owner)).toBe(2);
  });

  it("reads again when the first try saved nothing", async () => {
    save(needsUpTo(2500));
    askModel.mockResolvedValue(cheaper);

    const { state } = await run(
      { intent: "change", pay: true, retry: true },
      { needs: needsUpTo(2500) },
    );

    expect(state?.result).toMatchObject({ needs: needsUpTo(2250) });
  });

  it("goes back to the earlier needs without opening homes or using an included change", async () => {
    await run({ pay: true });
    askModel.mockResolvedValue(cheaper);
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
