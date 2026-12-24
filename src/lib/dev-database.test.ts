// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  databaseNames,
  worktreeDatabases,
} from "../../scripts/dev-database.mjs";

describe("databaseNames", () => {
  it("names a dev and a test database after the worktree folder", () => {
    expect(databaseNames("feat-54-loseta-tiles")).toEqual({
      dev: "encaja_dev_feat_54_loseta_tiles",
      legacyTest: "encaja_test_feat_54_loseta_tiles",
    });
  });

  it("keeps apart folders that differ only in punctuation", () => {
    const names = ["feat-a-b", "feat_a_b", "feat-a.b", "feat-a--b"].map(
      (folder) => databaseNames(folder).dev,
    );

    expect(new Set(names).size).toBe(names.length);
  });

  it("never returns the main checkout's databases", () => {
    for (const folder of ["", "test", "encaja"]) {
      const { dev, legacyTest } = databaseNames(folder);
      expect([dev, legacyTest]).not.toContain("encaja");
      expect([dev, legacyTest]).not.toContain("encaja_test");
    }
  });

  it("keeps long folder names apart within PostgreSQL's limit", () => {
    const folder = "feat-123-" + "a".repeat(80);
    const first = databaseNames(`${folder}-one`);
    const second = databaseNames(`${folder}-two`);

    expect(first.legacyTest.length).toBeLessThanOrEqual(63);
    expect(first.legacyTest).not.toBe(second.legacyTest);
  });
});

describe("worktreeDatabases", () => {
  it("fails in a linked worktree that git can't read", () => {
    const folder = mkdtempSync(join(tmpdir(), "worktree-"));
    writeFileSync(join(folder, ".git"), "gitdir: /nonexistent\n");

    expect(() => worktreeDatabases(folder)).toThrow();
    rmSync(folder, { recursive: true });
  });
});
