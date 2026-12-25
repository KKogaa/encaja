// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyMigrations,
  splitStatements,
  turnOnWal,
} from "./apply-migrations.mts";

type Client = Parameters<typeof applyMigrations>[0];
type Statements = Parameters<Client["migrate"]>[0];

const first = { name: "1_first", sql: "CREATE TABLE a (x TEXT);\n" };
const second = { name: "2_second", sql: "CREATE TABLE b (x TEXT);\n" };

let recorded: string[];
let ran: unknown[];
let beforeMigrate: (name: string) => void;

const client = {
  execute: async () => ({ rows: recorded.map((name) => ({ name })) }),
  migrate: async ([record, ...statements]: Statements) => {
    const [name] = (record as unknown as { args: [string] }).args;
    beforeMigrate(name);
    recorded.push(name);
    ran.push(...statements);
    return [];
  },
} as unknown as Client;

beforeEach(() => {
  recorded = [];
  ran = [];
  beforeMigrate = () => {};
});

describe("applyMigrations", () => {
  it("applies each migration with its record, in name order", async () => {
    expect(await applyMigrations(client, [second, first])).toEqual([
      first.name,
      second.name,
    ]);
    expect(recorded).toEqual([first.name, second.name]);
    expect(ran).toEqual(["CREATE TABLE a (x TEXT)", "CREATE TABLE b (x TEXT)"]);
  });

  it("skips what is already applied", async () => {
    recorded = [first.name];

    expect(await applyMigrations(client, [first, second])).toEqual([
      second.name,
    ]);
    expect(ran).toEqual(["CREATE TABLE b (x TEXT)"]);
  });

  it("goes on when another run applied the migration first", async () => {
    beforeMigrate = (name) => {
      if (name !== first.name) return;
      recorded.push(name);
      throw new Error("UNIQUE constraint failed: schema_migrations.name");
    };

    await applyMigrations(client, [first, second]);

    expect(ran).toEqual(["CREATE TABLE b (x TEXT)"]);
  });

  it("stops at a migration that fails", async () => {
    beforeMigrate = () => {
      throw new Error("no such table: c");
    };

    await expect(applyMigrations(client, [first, second])).rejects.toThrow(
      "no such table",
    );
    expect(recorded).toEqual([]);
  });
});

describe("turnOnWal", () => {
  it("tries again while another run holds the file", async () => {
    const execute = vi
      .fn()
      .mockRejectedValueOnce(new Error("SQLITE_BUSY: database is locked"))
      .mockResolvedValue({ rows: [] });

    await turnOnWal({ execute });

    expect(execute).toHaveBeenCalledTimes(2);
  });

  it("stops when the file stays busy", async () => {
    const execute = vi.fn().mockRejectedValue(new Error("SQLITE_BUSY"));

    await expect(turnOnWal({ execute })).rejects.toThrow("SQLITE_BUSY");
  });

  it("doesn't repeat another error", async () => {
    const execute = vi.fn().mockRejectedValue(new Error("SQLITE_CANTOPEN"));

    await expect(turnOnWal({ execute })).rejects.toThrow("SQLITE_CANTOPEN");
    expect(execute).toHaveBeenCalledTimes(1);
  });
});

describe("splitStatements", () => {
  it("splits at the end of a line and leaves out comments", () => {
    const sql = [
      "-- Two; statements",
      "CREATE TABLE a (x TEXT);",
      "",
      "INSERT INTO a (x) VALUES",
      "    ('one; two');",
      "-- That's all;",
    ].join("\n");

    expect(splitStatements(sql)).toEqual([
      "-- Two; statements\nCREATE TABLE a (x TEXT)",
      "INSERT INTO a (x) VALUES\n    ('one; two')",
    ]);
  });

  it("refuses two statements on one line, because only the first would run", () => {
    const sql = "CREATE TABLE a (x TEXT); CREATE TABLE b (x TEXT);";

    expect(() => splitStatements(sql)).toThrow("End the line");
  });
});
