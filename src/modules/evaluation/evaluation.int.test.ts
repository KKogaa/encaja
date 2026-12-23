import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { liveAi, replayAi } from "./ai";
import { fullReport, passed, summary } from "./report";
import { runEvaluation, type TestSet } from "./run-evaluation";
import { savedAnswersSchema, type SavedAnswers } from "./saved-answers";
import { cases, rate } from "./test-set/cases";
import { listings } from "./test-set/listings";

const mode = process.env.EVAL_MODE ?? "check";

const answersFile = new URL("./saved-answers.json", import.meta.url);
const testSet: TestSet = { cases, listings, rate };

const knownFailures = [
  "must_have C08 L16",
  "must_have C09 L12",
  "top_3 C09 L10",
  "must_have C10 L25",
  "top_3 C10 L50",
  "must_have C11 L26",
  "top_3 C11 L01",
  "must_have C25 L26",
];

async function evaluate() {
  if (mode !== "live") {
    const saved = savedAnswersSchema.parse(
      JSON.parse(readFileSync(answersFile, "utf8")),
    );
    const evaluation = await runEvaluation(testSet, replayAi(saved));
    return { evaluation, origin: saved.origin };
  }
  const recorded: SavedAnswers = {
    origin: `live run of ${new Date().toISOString().slice(0, 10)}`,
    listings: {},
    requests: {},
    explanations: {},
  };
  const evaluation = await runEvaluation(testSet, liveAi(recorded));
  writeFileSync(answersFile, `${JSON.stringify(recorded, null, 2)}\n`);
  mkdirSync("private", { recursive: true });
  writeFileSync(
    "private/evaluation-report.md",
    fullReport(evaluation, recorded.origin),
  );
  return { evaluation, origin: recorded.origin };
}

describe("match quality on the fixed test set", () => {
  it("meets its targets, or fails only as recorded", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { evaluation, origin } = await evaluate();
    warn.mockRestore();
    const report = summary(evaluation, origin);
    process.stdout.write(`${report}\n`);

    if (mode === "check")
      expect(
        evaluation.failures.map(
          ({ kind, where, detail }) => `${kind} ${where} ${detail}`,
        ),
      ).toEqual(knownFailures);
    else expect(passed(evaluation), report).toBe(true);
  }, 900_000);
});
