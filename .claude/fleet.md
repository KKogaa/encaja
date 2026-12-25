# encaja: fleet config

## Local checks

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`
- only the tests of the change: `pnpm vitest run <path>`

Unit tests only, no database (ADR 0017). CI runs everything; don't run the whole `pnpm test` locally.
A change to credits, purchases, refunds or `src/server/write-transaction.ts` also needs `pnpm test:money`, the
one exception (ADR 0018). Running the app or `pnpm eval` needs `pnpm db:deploy` once in the worktree: it
makes the worktree's own file, `data/encaja.db`, unless `TURSO_DATABASE_URL` is set.

## Screen changes

For a change a person sees, look at it before the reviewer. With the app running (`pnpm dev -p <port>`,
a free port), run `SHOTS_URL=http://localhost:<port> pnpm shots <path>...`, open the PNGs, fix what
looks wrong (overflow, repeated or cut-off text, too much text, hidden actions) and recapture. It is run
by hand, not a check: it sees the first screenful of a page as it loads, signed in as the local user.

## Safety limits

- Older checkouts may still use the Postgres server on port 5433. Don't stop, recreate or re-port it, and
  don't delete its volume. The note stays until the human removes that server.
- Never point a local command at a hosted Turso database.
