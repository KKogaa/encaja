import { defineConfig } from "vitest/config";
import { alias } from "./vitest.config.mts";

export default defineConfig({
  resolve: { alias },
  test: {
    environment: "node",
    include: ["tests/money/money.check.ts"],
    testTimeout: 240_000,
    hookTimeout: 60_000,
  },
});
