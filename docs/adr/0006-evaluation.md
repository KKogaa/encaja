# 0006. Our own evaluation runner

- **Status:** accepted; CI no longer runs it ([ADR 0017](0017-unit-tests-only.md))
- **Date:** 2026-12-22
- **Deciders:** Andrés

## Context

We need to know whether a model or prompt change made matches worse, without paying for AI on every pull
request and without real listings in a public repo. [Product brief and backlog](https://github.com/users/KKogaa/projects/10) (private board).

## Options

1. **Small TypeScript runner in this repo**: Pros: uses the app's own schemas and ranking, nothing new to
   learn. Cons: we write the report.
2. **promptfoo**: Pros: ready-made comparisons and reports. Cons: another configuration language, and our
   checks would still be custom code.
3. **Hosted evaluation platform**: Pros: dashboards and history. Cons: another account that receives our
   data, too much for 30 cases.

## Decision

Option 1.

- Pull requests run free, repeatable tests against saved AI answers.
- A paid run against the live models is started by hand before a release and before any model or prompt
  change.
- The test set is 30 invented requests in Spanish. No real listings or user text.

| Release check                         | Required    |
| ------------------------------------- | ----------- |
| Invented attributes                   | 0           |
| Results that break a must-have        | 0           |
| Expected best listing in the top 3    | 80% or more |
| Andrés reads a sample of explanations | done        |

## Consequences

- CI needs no AI key.
- Saved answers go stale when a prompt or schema changes and must be recorded again.
- #15 builds the test set and the report. Thirty cases catch large regressions, not small ones; add
  cases as failures appear.
