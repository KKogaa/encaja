# 0017. Unit tests only

- **Status:** accepted
- **Date:** 2026-12-24
- **Deciders:** Andrés

## Context

Integration tests against Postgres made checks slower and every worktree needed a second database. The
evaluation of [ADR 0006](0006-evaluation.md) ran in pull requests as one of them.

## Options

1. **Unit tests only**, with fakes for the database. Pros: no database to test, fast. Cons: nothing checks
   locks, unique keys or queries against Postgres.
2. **Keep the integration tests**. Pros: those stay checked. Cons: the cost above.

## Decision

Option 1. This replaces the first point of ADR 0006's decision: pull requests no longer run the evaluation.
`pnpm eval` is run by hand. The rest of ADR 0006 stands.

## Consequences

- `pnpm test` needs no database. CI still applies the migrations and starts the built app.
- Concurrent spending, duplicate payment notices and SQL queries are not tested.
- A pull request can make matches worse without CI noticing: run `pnpm eval` when ranking, reading or
  explanations change.
