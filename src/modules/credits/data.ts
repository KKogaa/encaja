import "server-only";
import { isAccountDeleted } from "@/modules/account/data";
import { lowestPrice } from "@/modules/purchases/config";
import { hasVerifiedEmail } from "@/server/auth";
import { getDb } from "@/server/db";
import { inWriteTransaction } from "@/server/write-transaction";
import { creditsConfig } from "./config";
import { coverage } from "./coverage";
import {
  balanceOf,
  reservedCredits,
  spentByAssistantToday,
  type Db,
} from "./ledger";
import {
  changeReasonSchema,
  resultPrice,
  type BalanceChange,
  type Credits,
  type Refusal,
  type ResultKind,
} from "./schema";

export type ResultRequest = {
  kind: ResultKind;
  request: string;
  pay: boolean;
};

export type LimitedCall<Result> = {
  byAssistant: boolean;
  refusal: (db: Db) => Promise<Refusal | undefined>;
  findSaved: (db: Db, result: Result) => Promise<Result | undefined>;
  save: (db: Db, result: Result) => Promise<void>;
};

type Spender = Pick<LimitedCall<never>, "byAssistant" | "refusal"> | undefined;

export type Charge = "credit" | "refinement";

export type Delivery<Result> =
  | { status: "delivered"; result: Result; charge?: Charge }
  | { status: "no_match" }
  | { status: Refusal };

type Start = { status: "ready"; reservationId?: string } | { status: Refusal };

const startingKey = "starting";

async function grantStartingCredits(ownerId: string): Promise<void> {
  const key = startingKey;
  const granted = await getDb().creditEntry.count({ where: { ownerId, key } });
  if (granted || !(await hasVerifiedEmail(ownerId))) return;
  await inWriteTransaction(async (db) => {
    if (await isAccountDeleted(db, ownerId)) return;
    await db.creditEntry.upsert({
      where: { ownerId_key: { ownerId, key } },
      create: { ownerId, key, amount: creditsConfig().starting },
      update: {},
    });
  });
}

function paidResults(db: Db, ownerId: string, kind: ResultKind) {
  return db.creditResult.findMany({
    where: { ownerId, kind },
    orderBy: { createdAt: "desc" },
    select: { request: true, entryId: true },
  });
}

type Opened = Pick<ResultRequest, "kind" | "request">;

function entryKey({ kind, request }: Opened): string {
  return kind === "assistant_shortlist"
    ? `shortlist:assistant:${request}`
    : `${kind}:${request}`;
}

function openedOnSite(db: Db, ownerId: string, { kind, request }: Opened) {
  if (kind !== "assistant_shortlist") return null;
  return db.creditResult.findFirst({
    where: { ownerId, kind: "shortlist", request },
    select: { entryId: true },
  });
}

async function coverageOf(
  db: Db,
  ownerId: string,
  opened: Opened,
): Promise<{ entryId: string | undefined; opened: boolean }> {
  const { kind, request } = opened;
  const onSite = await openedOnSite(db, ownerId, opened);
  if (onSite) return { entryId: onSite.entryId, opened: true };
  const paid = await paidResults(db, ownerId, kind);
  const { entryId } = coverage(
    paid,
    request,
    creditsConfig().refinements[kind],
  );
  return {
    entryId,
    opened: paid.some((result) => result.request === request),
  };
}

export async function hasOpened(
  ownerId: string,
  kind: ResultKind,
  request: string,
): Promise<boolean> {
  return (await coverageOf(getDb(), ownerId, { kind, request })).opened;
}

export async function assistantRefusal(
  db: Db,
  ownerId: string,
  dailyLimit: number,
): Promise<Refusal | undefined> {
  const left = dailyLimit - (await spentByAssistantToday(db, ownerId));
  if (left < resultPrice) return "daily_limit";
  const reserved = await reservedCredits(db, ownerId, true);
  return left - reserved < resultPrice ? "busy" : undefined;
}

async function refusal(
  db: Db,
  ownerId: string,
  { pay }: ResultRequest,
  spender: Spender,
): Promise<Refusal | undefined> {
  if (!pay) return "needs_credit";
  const limited = await spender?.refusal(db);
  if (limited) return limited;
  const balance = await balanceOf(db, ownerId);
  if (balance < resultPrice) return "no_credits";
  const reserved = await reservedCredits(db, ownerId);
  return balance - reserved < resultPrice ? "busy" : undefined;
}

async function start(
  ownerId: string,
  request: ResultRequest,
  spender: Spender,
): Promise<Start> {
  return inWriteTransaction(async (db) => {
    await db.creditReservation.deleteMany({
      where: { ownerId, expiresAt: { lte: new Date() } },
    });
    const { entryId } = await coverageOf(db, ownerId, request);
    if (entryId) return { status: "ready" };
    const refused = await refusal(db, ownerId, request, spender);
    if (refused) return { status: refused };
    const expiresAt = new Date(Date.now() + creditsConfig().reservationMs);
    const { id } = await db.creditReservation.create({
      data: { ownerId, expiresAt, byAssistant: spender?.byAssistant },
    });
    return { status: "ready", reservationId: id };
  });
}

async function release(ownerId: string, id: string | undefined) {
  if (id)
    await inWriteTransaction((db) =>
      db.creditReservation.deleteMany({ where: { id, ownerId } }),
    );
}

async function charge(
  db: Db,
  ownerId: string,
  request: ResultRequest,
  spender: Spender,
): Promise<{ refused: Refusal } | { charge?: Charge }> {
  const { kind, request: text } = request;
  const { entryId, opened } = await coverageOf(db, ownerId, request);
  if (opened) return {};
  if (entryId) {
    await db.creditResult.upsert({
      where: { ownerId_kind_request: { ownerId, kind, request: text } },
      create: { ownerId, kind, request: text, entryId },
      update: {},
    });
    return { charge: "refinement" };
  }
  const refused = await refusal(db, ownerId, request, spender);
  if (refused) return { refused };
  await db.creditEntry.create({
    data: {
      ownerId,
      key: entryKey(request),
      amount: -resultPrice,
      byAssistant: spender?.byAssistant,
      results: { create: { ownerId, kind, request: text } },
    },
  });
  return { charge: "credit" };
}

async function settle<Result>(
  ownerId: string,
  request: ResultRequest,
  reservationId: string | undefined,
  result: Result,
  call: LimitedCall<Result> | undefined,
): Promise<Delivery<Result>> {
  return inWriteTransaction(async (db) => {
    if (reservationId)
      await db.creditReservation.deleteMany({
        where: { id: reservationId, ownerId },
      });
    const saved = await call?.findSaved(db, result);
    if (saved !== undefined) return { status: "delivered", result: saved };
    const charged = await charge(db, ownerId, request, call);
    if ("refused" in charged) return { status: charged.refused };
    await call?.save(db, result);
    return { status: "delivered", result, ...charged };
  });
}

export async function getBalance(ownerId: string): Promise<number> {
  await grantStartingCredits(ownerId);
  return balanceOf(getDb(), ownerId);
}

export async function getCredits(
  ownerId: string,
  kind: ResultKind,
): Promise<Credits> {
  await grantStartingCredits(ownerId);
  const db = getDb();
  const [balance, paid] = await Promise.all([
    balanceOf(db, ownerId),
    paidResults(db, ownerId, kind),
  ]);
  const refinementsPerCredit = creditsConfig().refinements[kind];
  const { freeRefinements } = coverage(paid, undefined, refinementsPerCredit);
  return {
    balance,
    priceFrom: lowestPrice(),
    freeRefinements,
    refinementsPerCredit,
    paid: paid.map(({ request }) => request),
  };
}

export async function addPurchasedCredits(
  db: Db,
  purchase: { id: string; ownerId: string; credits: number },
): Promise<void> {
  const { id, ownerId, credits } = purchase;
  const key = `purchase:${id}`;
  await db.creditEntry.upsert({
    where: { ownerId_key: { ownerId, key } },
    create: { ownerId, key, amount: credits },
    update: {},
  });
}

export async function getBalanceHistory(
  ownerId: string,
): Promise<BalanceChange[]> {
  await grantStartingCredits(ownerId);
  const entries = await getDb().creditEntry.findMany({
    where: { ownerId, amount: { not: 0 } },
    orderBy: { createdAt: "desc" },
  });
  return entries.map(({ id, key, amount, byAssistant, createdAt }) => ({
    id,
    reason: changeReasonSchema.parse(key.split(":")[0]),
    amount,
    byAssistant,
    createdAt,
  }));
}

export async function deliverResult<Result>(
  ownerId: string,
  request: ResultRequest,
  produce: () => Promise<Result | null>,
  call?: LimitedCall<Result>,
): Promise<Delivery<Result>> {
  await grantStartingCredits(ownerId);
  const started = await start(ownerId, request, call);
  if (started.status !== "ready") return started;
  const { reservationId } = started;
  try {
    const result = await produce();
    if (result === null) {
      await release(ownerId, reservationId);
      return { status: "no_match" };
    }
    return await settle(ownerId, request, reservationId, result, call);
  } catch (error) {
    await release(ownerId, reservationId);
    throw error;
  }
}
