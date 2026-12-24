import { Linter } from "eslint";
import { describe, expect, it } from "vitest";
import { restrictionConfigs } from "../../eslint.restrictions.mjs";

const linter = new Linter();

function breaks(code: string, filename = "src/example.ts") {
  return linter.verify(code, restrictionConfigs, { filename }).length;
}

describe("loop restrictions", () => {
  it("rejects while and do-while, accepts for-of", () => {
    expect(breaks("while (more()) read();")).toBe(1);
    expect(breaks("do read(); while (more());")).toBe(1);
    expect(breaks("for (const row of rows) read(row);")).toBe(0);
  });

  it("rejects a nested loop, accepts one that calls a function", () => {
    expect(breaks("for (const a of as) for (const b of bs) pair(a, b);")).toBe(
      1,
    );
    expect(breaks("for (const a of as) pairAll(a, bs);")).toBe(0);
  });

  it("counts loops per function, so a callback may have its own", () => {
    const inCallback = (body: string) =>
      `for (const a of as) register(() => { ${body} });`;

    expect(breaks(inCallback("for (const b of bs) check(a, b);"))).toBe(0);
    expect(breaks(inCallback("for (const b of bs) for (;;) check(b);"))).toBe(
      1,
    );
  });

  it("accepts a field contract's maximum length", () => {
    expect(breaks('const field = { type: "string", maxLength: 64 };')).toBe(0);
  });
});

describe("hardcoded timeout and limit restrictions", () => {
  it.each([
    ["request options", "ask({ timeout: 15_000 });", "ask({ timeout: ms });"],
    ["retry count", "ask({ maxRetries: 1 });", "ask({ maxRetries: 0 });"],
    ["token limit", "ask({ max_tokens: 4096 });", "ask({ max_tokens });"],
    ["size limit", "const maxTextLength = 600;", "const maxMonthly = 2500;"],
    [
      "parameter default",
      "function read(timeoutMs = 5000) {}",
      "function read(page = 1) {}",
    ],
    ["timer", "setTimeout(done, 5000);", "setTimeout(done, 0);"],
    ["interval", "setInterval(poll, 1000);", "setInterval(poll, everyMs);"],
    [
      "abort signal",
      "AbortSignal.timeout(5000);",
      "AbortSignal.timeout(timeoutMs);",
    ],
  ])("rejects a literal %s", (_, bad, good) => {
    expect(breaks(bad)).toBe(1);
    expect(breaks(good)).toBe(0);
  });

  it("accepts a configuration default", () => {
    expect(breaks("const config = { TIMEOUT_MS: count.catch(5_000) };")).toBe(
      0,
    );
  });

  it("accepts literals in tests, but not loops", () => {
    expect(breaks("ask({ timeout: 10 });", "src/a.test.ts")).toBe(0);
    expect(breaks("while (more()) read();", "src/a.test.ts")).toBe(1);
  });

  it("accepts an exception that gives its reason", () => {
    const code = [
      "// eslint-disable-next-line no-restricted-syntax -- fixed by the protocol",
      "setTimeout(done, 5000);",
    ].join("\n");

    expect(breaks(code)).toBe(0);
  });
});
