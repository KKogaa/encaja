// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { dbConfig } from "./db-config";

describe("dbConfig", () => {
  it.each([
    ["20000", 20_000],
    ["5000", 10_000],
    ["soon", 10_000],
  ])("reads a time limit of %s as %i ms", (value, expected) => {
    vi.stubEnv("DATABASE_TRANSACTION_TIMEOUT_MS", value);

    expect(dbConfig().transactionTimeoutMs).toBe(expected);
  });
});
