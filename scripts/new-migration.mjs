import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const compare = [
  "migrate",
  "diff",
  "--from-migrations",
  "prisma/migrations",
  "--to-schema",
  "prisma/schema.prisma",
  "--script",
];

/** @param {{ name?: string, sql: string, now: Date, folder: string }} migration */
export function writeMigration({ name, sql, now, folder }) {
  if (!name || !/^[a-z0-9_]+$/.test(name))
    throw new Error("Use --name with lowercase letters, numbers and _");
  if (!sql.trim() || sql.includes("This is an empty migration"))
    throw new Error("prisma/schema.prisma has no change to migrate");
  const time = now.toISOString().replace(/\D/g, "").slice(0, 14);
  const directory = join(folder, `${time}_${name}`);
  const path = join(directory, "migration.sql");
  mkdirSync(directory, { recursive: true });
  writeFileSync(path, sql);
  return path;
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { name: { type: "string" } } });
  const path = writeMigration({
    name: values.name,
    sql: execFileSync("prisma", compare, { encoding: "utf8" }),
    now: new Date(),
    folder: "prisma/migrations",
  });
  console.log(`Wrote ${path}. Read it, then run pnpm db:deploy.`);
}
