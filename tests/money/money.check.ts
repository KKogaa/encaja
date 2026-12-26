import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getBalance } from "@/modules/credits/data";
import { getDb } from "@/server/db";
import type { Action, Answer } from "./worker.mts";
import { startWorkers, type Helper } from "./workers";

type Seed = {
  starting?: number;
  assistantUsed?: number;
  assistantSpentToday?: true;
  purchase?: "pending" | "paid";
  refund?: true;
  chargeback?: true;
};
type Outcome = {
  balance: number;
  delivered: number;
  refunds: number;
  charges: number;
  newCharges: number;
  siteCharges: number;
  assistantCharges: number;
  results: number;
};
type Case = {
  name: string;
  action: Action;
  callsPerProcess?: number;
  seed: Seed;
  isRight: (outcome: Outcome) => boolean;
};

const rounds = 20;
const packCredits = 10;

const lastCredit: Case = {
  name: "the last credit",
  action: "spend",
  seed: { starting: 1 },
  isRight: ({ balance, delivered }) => balance === 0 && delivered === 1,
};
const repeatedNotice: Case = {
  name: "the same payment notice, repeated",
  action: "repeatNotice",
  seed: { starting: 3, purchase: "pending" },
  isRight: ({ balance }) => balance === 13,
};
const cases: Case[] = [
  lastCredit,
  {
    name: "the same request twice",
    action: "repeatRequest",
    seed: { starting: 3 },
    isRight: ({ balance }) => balance === 2,
  },
  {
    name: "two tabs that open the same list",
    action: "openSameList",
    callsPerProcess: 1,
    seed: { starting: 3 },
    isRight: ({ balance, delivered, charges, results }) =>
      balance === 2 && delivered === 2 && charges === 1 && results === 1,
  },
  {
    name: "two tabs that open different lists",
    action: "openOtherList",
    callsPerProcess: 1,
    seed: { starting: 3 },
    isRight: ({ balance, delivered, charges, results }) =>
      balance === 2 && delivered === 2 && charges === 1 && results === 2,
  },
  {
    name: "two tabs that open different lists with one credit",
    action: "openOtherList",
    callsPerProcess: 1,
    seed: { starting: 1 },
    isRight: ({ balance, delivered, charges, results }) =>
      balance === 0 && delivered === 2 && charges === 1 && results === 2,
  },
  {
    name: "two assistant calls with 1 list left and balance 0",
    action: "openAssistantOtherList",
    callsPerProcess: 1,
    seed: { starting: 0, assistantUsed: 9 },
    isRight: ({ balance, delivered, newCharges, results }) =>
      balance === 0 && delivered === 1 && newCharges === 0 && results === 10,
  },
  {
    name: "two assistant calls with 1 list left and balance 1",
    action: "openAssistantOtherList",
    callsPerProcess: 1,
    seed: { starting: 1, assistantUsed: 9 },
    isRight: ({ balance, delivered, newCharges }) =>
      balance === 0 && delivered === 2 && newCharges === 1,
  },
  {
    name: "two assistant calls with 1 list left and today's limit spent",
    action: "openAssistantOtherList",
    callsPerProcess: 1,
    seed: { starting: 5, assistantUsed: 9, assistantSpentToday: true },
    isRight: ({ balance, delivered, newCharges }) =>
      balance === 5 && delivered === 1 && newCharges === 0,
  },
  {
    name: "two assistant calls for different needs with none left",
    action: "openAssistantOtherList",
    callsPerProcess: 1,
    seed: { starting: 3 },
    isRight: ({ balance, delivered, newCharges, results }) =>
      balance === 2 && delivered === 2 && newCharges === 1 && results === 2,
  },
  {
    name: "two assistant calls for the same needs with none left",
    action: "openAssistantSameList",
    callsPerProcess: 1,
    seed: { starting: 3 },
    isRight: ({ balance, delivered, newCharges, results }) =>
      balance === 2 && delivered === 2 && newCharges === 1 && results === 1,
  },
  {
    name: "the site and the assistant open the same needs",
    action: "openSiteAndAssistantSameList",
    callsPerProcess: 1,
    seed: { starting: 3 },
    isRight: ({ balance, delivered, siteCharges, assistantCharges }) =>
      balance >= 0 &&
      delivered === 2 &&
      siteCharges <= 1 &&
      assistantCharges <= 1,
  },
  {
    name: "starting credits",
    action: "readBalance",
    seed: {},
    isRight: ({ balance }) => balance === 3,
  },
  repeatedNotice,
  {
    name: "different notices of one payment",
    action: "sendNotice",
    seed: { starting: 3, purchase: "pending" },
    isRight: ({ balance }) => balance === 13,
  },
  {
    name: "repeated refund notices",
    action: "sendRefundNotice",
    seed: { starting: 3, purchase: "paid", refund: true },
    isRight: ({ balance }) => balance === 3,
  },
  {
    name: "repeated chargeback notices",
    action: "sendChargebackNotice",
    seed: { starting: 3, purchase: "paid" },
    isRight: ({ balance }) => balance === 3,
  },
  {
    name: "a chargeback against a completed refund",
    action: "sendRefundOrChargeback",
    seed: { starting: 3, purchase: "paid", refund: true },
    isRight: ({ balance }) => balance === 3,
  },
  {
    name: "repeated notices of a reimbursed chargeback",
    action: "sendReimbursedNotice",
    seed: { starting: 3, purchase: "paid", chargeback: true },
    isRight: ({ balance }) => balance === 13,
  },
  {
    name: "a refund against a spend",
    action: "refundOrSpend",
    seed: { starting: 0, purchase: "paid" },
    isRight: ({ balance, delivered, refunds }) =>
      balance >= 0 && balance === packCredits * (1 - refunds) - delivered,
  },
];

const folder = mkdtempSync(join(tmpdir(), "encaja-money-"));
const env = {
  NODE_ENV: "test" as const,
  PATH: process.env.PATH,
  TURSO_DATABASE_URL: pathToFileURL(join(folder, "money.db")).href,
};
let owners = 0;

async function seedOwner({
  starting,
  assistantUsed,
  assistantSpentToday,
  purchase,
  refund,
  chargeback,
}: Seed) {
  const db = getDb();
  const ownerId = `renter-${++owners}`;
  const seededCharges = (assistantUsed ? 1 : 0) + (assistantSpentToday ? 1 : 0);
  if (starting !== undefined)
    await db.creditEntry.create({
      data: { ownerId, key: "starting", amount: starting + seededCharges },
    });
  if (assistantUsed) {
    const yesterday = new Date(Date.now() - 48 * 60 * 60_000);
    await db.creditEntry.create({
      data: {
        ownerId,
        key: "shortlist:assistant:seeded",
        amount: -1,
        byAssistant: true,
        createdAt: yesterday,
        results: {
          create: Array.from({ length: assistantUsed }, (_, index) => ({
            ownerId,
            kind: "assistant_shortlist",
            request: `seeded-${index}`,
            createdAt: yesterday,
          })),
        },
      },
    });
  }
  if (assistantSpentToday)
    await db.creditEntry.create({
      data: {
        ownerId,
        key: "shortlist:assistant:today",
        amount: -1,
        byAssistant: true,
      },
    });
  if (!purchase) return { ownerId, purchaseId: "" };
  const { id } = await db.purchase.create({
    data: {
      ownerId,
      credits: packCredits,
      priceInCentimos: 1000,
      status: purchase,
      providerReference: "invented",
      refund: refund && { create: {} },
      chargeback: chargeback && { create: {} },
    },
  });
  if (purchase === "paid")
    await db.creditEntry.create({
      data: { ownerId, key: `purchase:${id}`, amount: packCredits },
    });
  if (chargeback)
    await db.creditEntry.create({
      data: { ownerId, key: `refund:${id}:chargeback`, amount: -packCredits },
    });
  return { ownerId, purchaseId: id };
}

const isDelivered = (answer: Answer) =>
  "result" in answer &&
  (answer.result as { status?: string } | undefined)?.status === "delivered";

type Workers = ReturnType<typeof startWorkers>;

async function runRound(
  workers: Workers,
  { action, callsPerProcess, seed, isRight }: Case,
) {
  const target = await seedOwner(seed);
  const seededCharges =
    (seed.assistantUsed ? 1 : 0) + (seed.assistantSpentToday ? 1 : 0);
  const answers = await workers.runTogether(action, target, callsPerProcess);
  const { ownerId, purchaseId } = target;
  const db = getDb();
  const charges = await db.creditEntry.count({
    where: { ownerId, amount: { lt: 0 } },
  });
  const outcome = {
    balance: await getBalance(ownerId),
    delivered: answers.filter(isDelivered).length,
    refunds: await db.refund.count({ where: { purchaseId } }),
    charges,
    newCharges: charges - seededCharges,
    siteCharges: await db.creditEntry.count({
      where: { ownerId, amount: { lt: 0 }, byAssistant: false },
    }),
    assistantCharges: await db.creditEntry.count({
      where: { ownerId, amount: { lt: 0 }, byAssistant: true },
    }),
    results: await db.creditResult.count({ where: { ownerId } }),
  };
  return {
    isRight: isRight(outcome),
    errors: answers.flatMap((answer) =>
      "error" in answer ? [answer.error] : [],
    ),
  };
}

async function runCase(workers: Workers, tested: Case) {
  const tally = { wrongRounds: 0, failedCalls: 0, errors: new Set<string>() };
  for (let round = 0; round < rounds; round++) {
    const { isRight, errors } = await runRound(workers, tested);
    tally.wrongRounds += isRight ? 0 : 1;
    tally.failedCalls += errors.length;
    errors.forEach((error) => tally.errors.add(error));
  }
  console.log(
    `${tested.name}: ${tally.wrongRounds} wrong rounds of ${rounds}, ${tally.failedCalls} failed calls`,
  );
  return tally;
}

function withWorkers(helper: Helper) {
  let workers: Workers;
  beforeAll(async () => {
    workers = startWorkers(helper, env);
    await workers.ready();
  });
  afterAll(() => workers.stop());
  return (tested: Case) => runCase(workers, tested);
}

beforeAll(() => {
  const migrate = join(import.meta.dirname, "../../scripts/migrate.mts");
  execFileSync(process.execPath, ["--import", "tsx", migrate], { env });
  vi.stubEnv("TURSO_DATABASE_URL", env.TURSO_DATABASE_URL);
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("VERCEL_ENV", "");
});

afterAll(async () => {
  await getDb().$disconnect();
  rmSync(folder, { recursive: true });
});

describe("two processes that write money at once", () => {
  const run = withWorkers("protected");

  it.each(cases)("keep the balance right: $name", async (tested) => {
    expect(await run(tested)).toEqual({
      wrongRounds: 0,
      failedCalls: 0,
      errors: new Set(),
    });
  });
});

describe("control without a transaction", () => {
  const run = withWorkers("no-transaction");

  it("sees a wrong balance", async () => {
    expect((await run(lastCredit)).wrongRounds).toBeGreaterThan(0);
  });
});

describe("control with a transaction that reads first", () => {
  const run = withWorkers("read-first");

  it("sees failed calls", async () => {
    expect((await run(repeatedNotice)).failedCalls).toBeGreaterThan(0);
  });
});
