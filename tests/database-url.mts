import { config } from "dotenv";
import { databaseUrl, worktreeDatabases } from "../scripts/dev-database.mjs";

const { parsed } = config({ processEnv: {}, quiet: true });

export const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ||
  parsed?.TEST_DATABASE_URL ||
  databaseUrl(worktreeDatabases()?.test ?? "encaja_test");
