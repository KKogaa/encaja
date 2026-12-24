# encaja: fleet config

## Local checks

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`
- only the tests of the change: `pnpm vitest run <path>`

Unit tests only, no database (ADR 0017). CI runs everything; don't run the whole `pnpm test` locally.
Running the app or `pnpm eval` needs `pnpm db:up` and `pnpm db:deploy` once in the worktree.

## Safety limits

- The Postgres server on port 5433 is shared by every worktree. Never stop, recreate or re-port it
  (`pnpm db:down`, `docker compose down`), and never delete its volume.
- Drop only your own worktree's database (`pnpm db:drop`).
