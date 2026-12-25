# 0018. Turso (libSQL) with Prisma

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Andrés chose Turso; the tech-lead agent, unattended, decided the rest. Andrés confirms or
  reverts it

## Context

encaja moves from Neon Postgres ([ADR 0002](0002-database.md)) to Turso before its first deployment, so there
is no data to move. The code relies on things SQLite doesn't have: advisory locks, `FOR UPDATE`, `String[]`
and `skipDuplicates`. Credits and payments must stay correct when two requests arrive together.

Turso Cloud hosts [two engines](https://docs.turso.tech/turso-cloud.md): libSQL, a fork of SQLite, and a newer
rewrite that is in beta there. Its docs pair [libSQL and ORMs with `@libsql/client`](https://docs.turso.tech/sdk/ts/reference.md).

## Options

1. **Keep Prisma 7.10.1, with `@prisma/adapter-libsql`.** Pros: the queries stay; it passed the money tests
   below. Cons: `prisma migrate deploy` can't reach Turso, and transactions need the rules below.
2. **`@libsql/client` with `batch()` only, as extracto does.** Pros: short write locks, one library. Cons: every
   query is rewritten, and the credit rules, which read rows and then decide in TypeScript, move into SQL.
3. **Drizzle.** Pros: supports libSQL. Cons: every query is rewritten, for no gain in safety.

## Decision

Option 1, on a **libSQL** database. The newer engine allows concurrent writes, which these rules were not
tested with, so don't create the database with `--tursodb`.

### Schema

| Postgres                              | libSQL                                                                       |
| ------------------------------------- | ---------------------------------------------------------------------------- |
| `String[]`                            | `Json`, read through Zod                                                     |
| `@db.Date`                            | `DateTime` at midnight UTC                                                   |
| `@db.Decimal(8, 4)`                   | `Decimal`, stored as a float; 300 random four-decimal values came back equal |
| Enums, `Json`, cascades, foreign keys | Unchanged                                                                    |
| `createMany` with `skipDuplicates`    | `upsert` with an empty update, or find then create in a write transaction    |

JSON equality compares text, so key order matters. The one query that uses it, in `listings/data.ts`, compares
with the value it has just read, and that works.

### Money rules

1. Every change to credits, purchases or refunds runs in one helper, `inWriteTransaction()`. It replaces
   `pg_advisory_xact_lock` and `FOR UPDATE`.
2. Its first statement is a write that matches no row: `UPDATE districts SET slug = slug WHERE false`. That takes
   the database's only write lock before anything is read. The adapter always starts transactions as
   `DEFERRED`, with no setting for it, so without this a transaction reads first and can fail when it writes.
3. If the database is busy, the helper runs the whole transaction again, a few times, after a short random wait.
   It retries nothing else. It recognises `SQLITE_BUSY` in the message, because the Prisma code differs: `P1008`
   or `P2010` on a file, `P2039` over the network. Unique key errors change too, from `P2002` to `P2039`.
4. The unique keys stay as the second barrier. Granting starting credits moves into the helper: outside it,
   half of the simultaneous requests failed.
5. No AI, payment or other network call happens inside a transaction. Turso ends one after
   [5 seconds](https://docs.turso.tech/sdk/ts/reference.md) and all writers wait meanwhile.

### Migrations

`pnpm db:deploy` becomes a small script, the same for a local file, CI and Turso. It applies each new
`prisma/migrations/*/migration.sql` together with its row in `schema_migrations`, all or nothing.
`vercel-build` runs it where `prisma migrate deploy` is now, which rejects `libsql://` with `P1013`.
`pnpm db:migrate` writes the SQL with `prisma migrate diff --from-migrations`. The 15 migrations become one,
which keeps the district rows.

The script uses the client's `migrate()`, **not `batch()`**. To change a column, Prisma rebuilds the table, and
inside `batch()` dropping the old one deletes the rows that depend on it. In the spike, rebuilding `purchases`
with `batch()` lost its payment notice and refund without an error; `migrate()` kept both.

### Environments

| Where                | Database                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------- |
| Local, each worktree | A git-ignored file in the checkout, when `TURSO_DATABASE_URL` is unset. No server or `.env` |
| CI                   | The same file, new in every run. No secrets                                                 |
| Pull request preview | One shared Turso database, `encaja-preview`, with invented data and its own token           |
| Production           | The Turso database `encaja`, in `aws-us-east-1`, next to the functions in `iad1`            |

- On Vercel, the app and the migration script stop if the URL is missing or doesn't fit `VERCEL_ENV`: a preview
  accepts only a host that starts with `encaja-preview-`, and production refuses that host. They never fall back to a file.
- A database per pull request would need a Turso account token in CI, which uses no secrets.
- Local files use WAL and a 5 second busy timeout. Without them, plain reads failed while another process wrote.

### Tests

This is the one exception to [ADR 0017](0017-unit-tests-only.md): `pnpm test:money`, run by CI, starts two
processes that call the real credit and purchase functions on a temporary libSQL file. It needs no server or
account. It covers spending the last credit, the same request twice, starting credits, repeated and different
payment notices, repeated refund notices, and a refund against a spend. It checks the balances and that no
request fails. Everything else stays a unit test with fakes.

### Matching extracto

Same: a libSQL database, `@libsql/client`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, a `schema_migrations` table and
separate databases per project. Different:

- **`@libsql/client` 0.17.4, not 0.18.0:** the adapter asks for `^0.17.0`, and two copies would be installed.
- **Transactions, not only `batch()`:** see option 2.
- **`migrate()`, not `batch()`, for migrations:** see above.

## Evidence

A throwaway spike ran the real credit and purchase code, changed as above, in separate processes with one
client each. "Network" is Turso's open-source server, `sqld` 0.24.32, on the same machine. **Hosted Turso has not been
tested.** Each round sent ten simultaneous
requests from every process, two processes unless stated.

| Setup                                 | Rounds per case | Broken balances | Failed requests                                  |
| ------------------------------------- | --------------- | --------------- | ------------------------------------------------ |
| No transaction (control), file        | 20              | 20 of 20        | Balance of -9: one credit spent 10 times         |
| Transaction that reads first, file    | 20              | 0               | 200 of 400 payment notices: `database is locked` |
| **Write first, file**                 | 20              | 0               | 0                                                |
| **Write first, file, four processes** | 10              | 0               | 0                                                |
| Transaction that reads first, network | 10              | 0               | 10 of 200 payment notices: `database is locked`  |
| **Write first, network**              | 10              | 0               | 0                                                |

The control row is the spending case. The others cover every case listed under Tests, except that reading first
over the network was tried only with spending, starting credits and repeated notices. Reading first never broke a
balance: SQLite refused the later write. So the first statement avoids errors; it isn't what keeps balances right.
With it, retries were needed only when the file had no busy timeout.

A transaction held for 8 seconds on `sqld` was cancelled: the waiting one committed after 5.0 seconds and the
first left no rows. A failed migration left nothing behind, and of two run together only one applied.

## Consequences

- There is one writer at a time for the whole database, not per account. Delivering a paid result takes two
  such transactions, the longer with ten round trips, so keep the database in the functions' region.
- Within one app instance, everything else waits while a transaction is open.
- Every pull request's migrations reach the shared preview database. Adding first, as the rules ask, keeps the
  others working. If an unmerged migration breaks it, recreate it.
- Code can't rely on `P2002`. Raw SQL must set dates itself: SQLite's default uses another text format.
- The free plan has [5 GB, 10 million written rows a month and one day of restore](https://turso.tech/pricing).
- Turso is [now part of Supabase](https://turso.tech/pricing) and [focuses on its new engine](https://docs.turso.tech/libsql.md),
  though it still recommends libSQL for critical work. Leaving libSQL would mean repeating the money tests.

## Work to do

Start from `master` after #86.

1. **`refactor`: one door for money writes, still on Postgres. Label: hard.** Carries this ADR. Add
   `inWriteTransaction()` in `src/server/`; use it in `credits/data.ts`, `credits/ledger.ts`, `purchases/data.ts`,
   `purchases/refunds.ts` and `purchases/lock-purchase.ts`, keeping today's locks. Replace `skipDuplicates` there and in
   `exchange-rate/data.ts` and `shared-listings/data.ts`. Update `tests/fake-db.ts` and the tests.
2. **`feat`: switch to libSQL. Label: hard.** `prisma/schema.prisma`, one new migration and `migration_lock.toml`;
   `src/server/db.ts`; the lock and retry; the list columns in `listings/data.ts` and `assistant/spending.ts`; the
   migration script and Vercel check; `pnpm test:money`; `package.json`, lockfile, `prisma.config.ts`, `next.config.ts`,
   `vitest.eval.config.mts`, `scripts/smoke.mjs`, `ci.yml`, `.gitignore`, `.env.example`, `AGENTS.md`, `.claude/fleet.md`.
   Check that `sources`, `refunds`, `alerts`, `eval` and `smoke` work, and that the Vercel build includes libSQL's
   native package.
3. **`chore`: remove Postgres and rewrite the deploy guide.** Delete `compose.yaml`, `scripts/dev-database.mjs` and its test,
   `scripts/drop-database.mjs`, `scripts/use-worktree-database.mjs`, the `.workmux.yaml` hook, and `db:up`, `db:down` and
   `db:drop`. Update `docs/deploy.md`, `docs/shared-listings.md` and `README.md`.

### Steps for Andrés

After the second pull request is merged:

1. Run `turso auth login`, then `turso group list`. If there is no group, run
   `turso group create default --location aws-us-east-1`. The free plan allows one group, so extracto's is shared; if
   it is in another region, decide whether to accept the slower writes or pay for a second group.
2. Run `turso db create encaja --group <group>` and `turso db create encaja-preview --group <group>`, without `--tursodb`.
3. For each one, get the URL with `turso db show <name> --url` and a token with `turso db tokens create <name>`.
   Use database tokens, never a group token, which opens both.
4. In Vercel, add `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` twice: `encaja`'s for **Production** only, `encaja-preview`'s
   for **Preview** only. Paste them straight into Vercel, never into the repo, an issue or a chat. Remove
   `DATABASE_URL` and `DATABASE_URL_UNPOOLED` if they exist.
5. Check that the project exposes Vercel's system environment variables, so `VERCEL_ENV` is set.
6. Deploy a preview first. Check in its build log that it migrated `encaja-preview`, then sign in and spend a
   starting credit (the test payment provider works only on your machine). Then deploy production and turn automatic deployments back on.
7. When no worktree uses Postgres any more, stop the shared server and delete its volume.
