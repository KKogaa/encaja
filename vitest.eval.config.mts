// `pnpm eval`: match quality on the fixed test set, against this checkout's database.
import "dotenv/config";
import { defineConfig } from "vitest/config";
import { applyWorktreeDatabase, databaseUrl } from "./scripts/dev-database.mjs";
import { alias } from "./vitest.config.mts";

applyWorktreeDatabase();
process.env.DATABASE_URL ||= databaseUrl("encaja");

export default defineConfig({
  resolve: { alias },
  test: {
    environment: "node",
    include: ["src/modules/evaluation/evaluation.eval.ts"],
  },
});
