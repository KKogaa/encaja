import { execFileSync } from "node:child_process";
import { testDatabaseUrl } from "./database-url.mts";

export default function setup() {
  execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
    env: {
      ...process.env,
      DATABASE_URL: testDatabaseUrl,
      DATABASE_URL_UNPOOLED: testDatabaseUrl,
    },
    stdio: "inherit",
  });
}
