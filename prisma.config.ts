import "dotenv/config";
import { defineConfig } from "prisma/config";
import { applyWorktreeDatabase } from "./scripts/dev-database.mjs";

applyWorktreeDatabase();

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    url: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
  },
});
