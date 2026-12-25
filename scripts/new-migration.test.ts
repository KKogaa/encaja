// @vitest-environment node
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { writeMigration } from "./new-migration.mjs";

const now = new Date("2027-02-03T04:05:06.789Z");
const sql = "-- CreateTable\nCREATE TABLE a (x TEXT);\n";
let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "encaja-migrations-"));
});

afterEach(() => rmSync(folder, { recursive: true }));

describe("writeMigration", () => {
  it("writes the SQL in a folder named after the time and the name", () => {
    const path = writeMigration({ name: "add_a", sql, now, folder });

    expect(path).toBe(join(folder, "20270203040506_add_a", "migration.sql"));
    expect(readFileSync(path, "utf8")).toBe(sql);
  });

  it.each([
    ["an empty output", { name: "add_a", sql: "\n" }],
    [
      "an empty migration",
      { name: "add_a", sql: "-- This is an empty migration.\n" },
    ],
    ["no name", { name: undefined, sql }],
    ["a name that is a path", { name: "../a", sql }],
  ])("writes nothing for %s", (_, migration) => {
    expect(() => writeMigration({ ...migration, now, folder })).toThrow();
    expect(readdirSync(folder)).toEqual([]);
  });
});
