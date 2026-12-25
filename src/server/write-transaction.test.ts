// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb, moneyTables } from "../../tests/fake-db";
import { inWriteTransaction } from "./write-transaction";

const fake = fakeDb();
const getDb = vi.fn<() => unknown>();
const pause = vi.fn(async (ms: number) => ms);
vi.mock("@/server/db", () => ({ getDb: () => getDb() }));
vi.mock("node:timers/promises", () => ({
  setTimeout: (ms: number) => pause(ms),
}));

type Writer = Record<string, { create: (args: object) => Promise<unknown> }>;
type Transaction = (work: (db: Writer) => Promise<unknown>) => Promise<unknown>;

const writeTo = (table: string) => (db: unknown) =>
  (db as Writer)[table]!.create({ data: { ownerId: "renter" } });

beforeEach(() => {
  fake.reset();
  getDb.mockReturnValue(fake.db);
  pause.mockClear();
});

describe("inWriteTransaction", () => {
  it("writes before the change and returns its result", async () => {
    const steps: string[] = [];
    const client = {
      $executeRaw: async (sql: readonly string[]) => steps.push(sql.join("?")),
    };
    getDb.mockReturnValue({
      $transaction: (work: (db: unknown) => Promise<unknown>) => work(client),
    });

    const result = await inWriteTransaction(async (db) => {
      expect(db).toBe(client);
      steps.push("change");
      return "done";
    });

    expect(result).toBe("done");
    expect(steps).toEqual([expect.stringMatching(/^UPDATE /), "change"]);
  });

  it("passes on the error of a change that fails", async () => {
    await expect(
      inWriteTransaction(async () => {
        throw new Error("no balance");
      }),
    ).rejects.toThrow("no balance");
    expect(pause).not.toHaveBeenCalled();
  });

  it("runs the whole change again while the database is busy", async () => {
    const change = vi
      .fn(async () => "done")
      .mockRejectedValueOnce(new Error("SQLITE_BUSY: database is locked"))
      .mockRejectedValueOnce(new Error("SQLITE_BUSY_SNAPSHOT"));

    expect(await inWriteTransaction(change)).toBe("done");

    expect(change).toHaveBeenCalledTimes(3);
    const pauses = pause.mock.calls.map(([ms]) => ms);
    expect(pauses).toHaveLength(2);
    expect(Math.min(...pauses)).toBeGreaterThanOrEqual(20);
    expect(Math.max(...pauses)).toBeLessThanOrEqual(100);
  });

  it("gives up after 5 repeats", async () => {
    const change = vi.fn(async () => {
      throw new Error("SQLITE_BUSY: database is locked");
    });

    await expect(inWriteTransaction(change)).rejects.toThrow("SQLITE_BUSY");

    expect(change).toHaveBeenCalledTimes(6);
  });
});

describe.each(moneyTables)("a write to %s", (table) => {
  it("fails outside the helper", async () => {
    const { $transaction } = fake.db as { $transaction: Transaction };

    await expect(writeTo(table)(fake.db)).rejects.toThrow("outside");
    await expect($transaction(writeTo(table))).rejects.toThrow("outside");
    expect(fake.rows(table)).toEqual([]);
  });

  it("is saved inside the helper", async () => {
    await inWriteTransaction(writeTo(table));

    expect(fake.rows(table)).toHaveLength(1);
  });
});
