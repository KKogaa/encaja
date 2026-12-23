import type { Evaluation, Explained, FailureKind } from "./run-evaluation";

/** The release targets of ADR 0006. */
const minimumTop3 = 0.8;

function count({ failures }: Evaluation, kind: FailureKind): number {
  return failures.filter((failure) => failure.kind === kind).length;
}

export function targets(evaluation: Evaluation) {
  const { hits, of } = evaluation.top3;
  const invented = count(evaluation, "invented");
  const violations = count(evaluation, "must_have");
  const unread =
    count(evaluation, "not_read") + count(evaluation, "no_question");
  return [
    {
      name: "Model answers that could not be used (target 0)",
      value: String(unread),
      met: unread === 0,
    },
    {
      name: "Invented attributes (target 0)",
      value: String(invented),
      met: invented === 0,
    },
    {
      name: "Must-have violations (target 0)",
      value: String(violations),
      met: violations === 0,
    },
    {
      name: "Expected best in the top 3 (target 80% or more)",
      value: `${hits}/${of}`,
      met: hits >= of * minimumTop3,
    },
  ];
}

export function passed(evaluation: Evaluation): boolean {
  return targets(evaluation).every(({ met }) => met);
}

export function summary(evaluation: Evaluation, origin: string): string {
  return [
    `Answers: ${origin}`,
    ...targets(evaluation).map(
      ({ name, value, met }) => `${met ? "PASS" : "FAIL"} ${name}: ${value}`,
    ),
    ...evaluation.failures.map(
      ({ kind, where, detail }) => `  ${kind} ${where}: ${detail}`,
    ),
  ].join("\n");
}

function reordered({ formOrder, modelOrder }: Explained): boolean {
  return formOrder.join() !== modelOrder.join();
}

export function fullReport(evaluation: Evaluation, origin: string): string {
  const { explained } = evaluation;
  const changed = explained.filter(reordered);
  return [
    "# Match quality",
    "",
    "```text",
    summary(evaluation, origin),
    "```",
    "",
    "## Model order against form order",
    "",
    `${changed.length} of ${explained.length} homes differ.`,
    "",
    ...changed.map(
      ({ caseId, listingId, formOrder, modelOrder }) =>
        `- ${caseId} ${listingId}: ${formOrder.join(", ")} → ${modelOrder.join(", ")}`,
    ),
    "",
    "## Explanations",
    "",
    ...explained.map(
      ({ caseId, listingId, sentences }) =>
        `- ${caseId} ${listingId}: ${sentences.join(" · ")}`,
    ),
    "",
  ].join("\n");
}
