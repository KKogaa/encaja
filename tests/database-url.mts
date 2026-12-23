import { config } from "dotenv";

const { parsed } = config({ processEnv: {}, quiet: true });

export const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ||
  parsed?.TEST_DATABASE_URL ||
  "postgresql://encaja@localhost:5433/encaja_test";
