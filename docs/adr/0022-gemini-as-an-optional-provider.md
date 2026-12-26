# 0022. Gemini is an optional AI provider

- **Status:** accepted; amends [ADR 0005](0005-ai-provider-and-models.md)
- **Date:** 2026-12-26
- **Deciders:** Andrés

## Context

[ADR 0005](0005-ai-provider-and-models.md) chose Claude for both AI jobs, reading text and picking each
home's main reason. Gemini Flash-Lite may do them for less. We have not measured it on our test set.

## Options

1. **Claude only**: Pros: one provider, one set of terms. Cons: no comparison.
2. **Gemini as an option, chosen by the model's name**: Pros: the evaluation can compare both, and each job
   can switch alone. Cons: a second request format to keep working.
3. **A multi-provider library**: Pros: more providers for free. Cons: a new dependency over two calls.

## Decision

Option 2. A model named `gemini-*` goes to Gemini's `generateContent` REST endpoint with plain `fetch`, using
`GEMINI_API_KEY`. Any other model goes to Claude. Claude stays the default. Whether it stays so is undecided
until the evaluation has measured both.

The rules of ADR 0005 hold for both providers: phone numbers and emails are removed before the call, the
answer is validated with the same Zod schema, and prompts and answers are never logged.

## Consequences

- Comparing providers is two settings and `pnpm eval:live` ([ADR 0006](0006-evaluation.md)).
- Gemini's free tier is for invented data only: Google
  [may use the content and people may review it](https://ai.google.dev/gemini-api/terms). Real users need a
  project with active billing and a spend limit, and the privacy text must name the provider.
- Google limits the 2.5 models to accounts that have used them before.
- Gemini ignores some JSON Schema limits, such as text lengths. An answer outside them is rejected by Zod.
