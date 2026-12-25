import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { createClient } from "@libsql/client";
import { databaseConfig } from "../src/lib/database-url.ts";
import { applyMigrations } from "./apply-migrations.mts";

const root = join(import.meta.dirname, "..");
const folder = join(root, "prisma", "migrations");

const { values } = parseArgs({ options: { hosted: { type: "boolean" } } });
const env = values.hosted ? { ...process.env, VERCEL: "1" } : process.env;
const config = databaseConfig(env, root);

const isFile = config.url.startsWith("file:");
if (isFile) {
  const path = fileURLToPath(new URL(config.url, pathToFileURL(`${root}/`)));
  mkdirSync(dirname(path), { recursive: true });
}

const migrations = readdirSync(folder, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map(({ name }) => ({
    name,
    sql: readFileSync(join(folder, name, "migration.sql"), "utf8"),
  }));

const client = createClient(config);
try {
  if (isFile) await client.execute("PRAGMA journal_mode=WAL");
  const applied = await applyMigrations(client, migrations);
  console.log(
    applied.length
      ? `Applied: ${applied.join(", ")}`
      : "No migrations to apply.",
  );
} finally {
  client.close();
}
