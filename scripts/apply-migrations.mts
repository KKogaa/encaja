import { setTimeout as pause } from "node:timers/promises";
import type { Client } from "@libsql/client";

export type Migration = { name: string; sql: string };

type MigrationClient = Pick<Client, "execute" | "migrate">;

const walRepeats = 5;
const walPauseMs = 50;

export async function turnOnWal(
  client: Pick<Client, "execute">,
  repeatsLeft = walRepeats,
): Promise<void> {
  try {
    await client.execute("PRAGMA journal_mode=WAL");
    return;
  } catch (error) {
    const isBusy =
      error instanceof Error && error.message.includes("SQLITE_BUSY");
    if (!repeatsLeft || !isBusy) throw error;
  }
  await pause(walPauseMs);
  return turnOnWal(client, repeatsLeft - 1);
}

const isOnlyComments = (statement: string) =>
  statement.split("\n").every((line) => /^\s*(--.*)?$/.test(line));

const holdsTwoStatements = (statement: string) =>
  statement.replace(/--.*$|'[^']*'/gm, "").includes(";");

export function splitStatements(sql: string): string[] {
  const statements = sql
    .split(/;[ \t]*\r?$/m)
    .filter((statement) => !isOnlyComments(statement))
    .map((statement) => statement.trim());
  const joined = statements.find(holdsTwoStatements);
  if (joined) throw new Error(`End the line after each ";": ${joined}`);
  return statements;
}

async function appliedNames(client: MigrationClient): Promise<Set<unknown>> {
  const { rows } = await client.execute("SELECT name FROM schema_migrations");
  return new Set(rows.map(({ name }) => name));
}

async function applyMigration(
  client: MigrationClient,
  { name, sql }: Migration,
): Promise<void> {
  const record = {
    sql: "INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)",
    args: [name, new Date().toISOString()],
  };
  try {
    await client.migrate([record, ...splitStatements(sql)]);
  } catch (error) {
    const appliedElsewhere = (await appliedNames(client)).has(name);
    if (!appliedElsewhere) throw error;
  }
}

export async function applyMigrations(
  client: MigrationClient,
  migrations: Migration[],
): Promise<string[]> {
  await client.execute(
    "CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)",
  );
  const applied = await appliedNames(client);
  const pending = migrations
    .filter(({ name }) => !applied.has(name))
    .toSorted((a, b) => (a.name < b.name ? -1 : 1));
  for (const migration of pending) await applyMigration(client, migration);
  return pending.map(({ name }) => name);
}
