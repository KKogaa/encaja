// @vitest-environment node
import { describe, expect, it } from "vitest";
import { databaseNames } from "../../scripts/dev-database.mjs";

describe("databaseNames", () => {
  it("names a dev and a test database after the worktree folder", () => {
    expect(databaseNames("feat-54-loseta-tiles")).toEqual({
      dev: "encaja_dev_feat_54_loseta_tiles",
      test: "encaja_test_feat_54_loseta_tiles",
    });
  });

  it("never returns the main checkout's databases", () => {
    for (const folder of ["", "test", "encaja"]) {
      const { dev, test } = databaseNames(folder);
      expect([dev, test]).not.toContain("encaja");
      expect([dev, test]).not.toContain("encaja_test");
    }
  });

  it("keeps long folder names apart within PostgreSQL's limit", () => {
    const folder = "feat-123-" + "a".repeat(80);
    const first = databaseNames(`${folder}-one`);
    const second = databaseNames(`${folder}-two`);

    expect(first.test.length).toBeLessThanOrEqual(63);
    expect(first.test).not.toBe(second.test);
  });
});
