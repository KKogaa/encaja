// Which databases a checkout uses on the shared local server. Node built-ins only:
// dropping a worktree's databases must work without node_modules.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { basename } from "node:path";

// PostgreSQL cuts identifiers at 63 characters.
const SLUG_LENGTH = 40;

/** @param {string} folder */
export function databaseNames(folder) {
  const slug = folder.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  const hash = createHash("sha256").update(folder).digest("hex").slice(0, 6);
  const short =
    slug.length > SLUG_LENGTH
      ? `${slug.slice(0, SLUG_LENGTH - hash.length - 1)}_${hash}`
      : slug;
  return { dev: `encaja_dev_${short}`, test: `encaja_test_${short}` };
}

/** Null in the main checkout and outside git, which keep encaja and encaja_test. */
export function worktreeDatabases(directory = process.cwd()) {
  let output;
  try {
    output = execFileSync(
      "git",
      [
        "rev-parse",
        "--path-format=absolute",
        "--git-dir",
        "--git-common-dir",
        "--show-toplevel",
      ],
      { cwd: directory, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    );
  } catch {
    return null;
  }
  const [gitDir, commonDir, root] = output.trim().split("\n");
  return gitDir === commonDir ? null : databaseNames(basename(root));
}

/** @param {string} name */
export const databaseUrl = (name) =>
  `postgresql://encaja@localhost:5433/${name}`;

/** Points a linked worktree at its own database, unless DATABASE_URL is set. */
export function applyWorktreeDatabase() {
  if (process.env.DATABASE_URL) return;
  const names = worktreeDatabases();
  if (names) process.env.DATABASE_URL = databaseUrl(names.dev);
}
