// Drops this worktree's databases from the shared server (`pnpm db:drop`).
import { spawnSync } from "node:child_process";
import { worktreeDatabases } from "./dev-database.mjs";

const compose = (...args) =>
  spawnSync("docker", ["compose", ...args], { encoding: "utf8" });

function readNames() {
  try {
    return worktreeDatabases();
  } catch (error) {
    // Failing here would abort `workmux remove`.
    console.warn(`Git can't read this worktree: ${error.message}`);
    return null;
  }
}

function drop() {
  const names = readNames();
  if (!names) return console.log("No worktree databases: nothing to drop.");

  const server = compose("ps", "--quiet", "--status", "running", "postgres");
  if (server.status !== 0 || !server.stdout.trim()) {
    return console.log("The database server isn't running: nothing dropped.");
  }

  for (const name of [names.dev, names.legacyTest]) {
    const result = compose(
      ...["exec", "-T", "postgres", "dropdb", "-U", "encaja"],
      ...["--if-exists", "--force", name],
    );
    if (result.status !== 0) throw new Error(result.stderr);
    console.log(`Dropped ${name}, if it existed.`);
  }
}

drop();
