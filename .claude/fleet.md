# encaja: fleet config

## Local checks

Run `pnpm db:up` and `pnpm db:deploy` once in the worktree, then:

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`
- `pnpm test:unit`
- only the integration tests of the change: `pnpm vitest run <path>.int.test.ts`

CI runs everything; don't run the whole `pnpm test` locally.

## Safety limits

- The Postgres server on port 5433 is shared by every worktree. Never stop, recreate or re-port it
  (`pnpm db:down`, `docker compose down`), and never delete its volume.
- Drop only your own worktree's databases (`pnpm db:drop`).
