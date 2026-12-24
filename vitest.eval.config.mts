import { config } from "dotenv";
import { defineConfig } from "vitest/config";
import { applyWorktreeDatabase, databaseUrl } from "./scripts/dev-database.mjs";
import { alias } from "./vitest.config.mts";

const file: Record<string, string> = {};
config({ processEnv: file, quiet: true });
if (file.DATABASE_URL) process.env.DATABASE_URL ||= file.DATABASE_URL;
applyWorktreeDatabase();
process.env.DATABASE_URL ||= databaseUrl("encaja");

export default defineConfig({
  resolve: { alias },
  test: {
    environment: "node",
    include: ["src/modules/evaluation/evaluation.eval.ts"],
  },
});
