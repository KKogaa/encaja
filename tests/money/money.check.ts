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
  purchase?: "pending" | "paid";
  refund?: true;
  chargeback?: true;
};
type Outcome = { balance: number; delivered: number; refunds: number };
type Case = {
  name: string;
  action: Action;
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

async function seedOwner({ starting, purchase, refund, chargeback }: Seed) {
  const db = getDb();
  const ownerId = `renter-${++owners}`;
  if (starting !== undefined)
    await db.creditEntry.create({
      data: { ownerId, key: "starting", amount: starting },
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

async function runRound(workers: Workers, { action, seed, isRight }: Case) {
  const target = await seedOwner(seed);
  const answers = await workers.runTogether(action, target);
  const { purchaseId } = target;
  const outcome = {
    balance: await getBalance(target.ownerId),
    delivered: answers.filter(isDelivered).length,
    refunds: await getDb().refund.count({ where: { purchaseId } }),
  };
  return {
    isRight: isRight(outcome),
    errors: answers.flatMap((answer) =>
      "error" in answer ? [answer.error] : [],
    ),
  };
}

async function runCase(workers: Workers, tested: Case) {
  const tally = { wrongBalances: 0, failedCalls: 0, errors: new Set<string>() };
  for (let round = 0; round < rounds; round++) {
    const { isRight, errors } = await runRound(workers, tested);
    tally.wrongBalances += isRight ? 0 : 1;
    tally.failedCalls += errors.length;
    errors.forEach((error) => tally.errors.add(error));
  }
  console.log(
    `${tested.name}: ${tally.wrongBalances} wrong balances in ${rounds} rounds, ${tally.failedCalls} failed calls`,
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
      wrongBalances: 0,
      failedCalls: 0,
      errors: new Set(),
    });
  });
});

describe("control without a transaction", () => {
  const run = withWorkers("no-transaction");

  it("sees a wrong balance", async () => {
    expect((await run(lastCredit)).wrongBalances).toBeGreaterThan(0);
  });
});

describe("control with a transaction that reads first", () => {
  const run = withWorkers("read-first");

  it("sees failed calls", async () => {
    expect((await run(repeatedNotice)).failedCalls).toBeGreaterThan(0);
  });
});
