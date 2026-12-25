# 0002. Neon Postgres with Prisma

- **Status:** superseded by 0018
- **Date:** 2026-12-22
- **Deciders:** Andrés

## Context

We store accounts' needs, facts read from pasted listings, evaluations and later a credit ledger: relational data that
needs transactions. Traffic starts near zero, so a fixed monthly cost is waste. [Product brief and backlog](https://github.com/users/KKogaa/projects/10) (private board).

## Options

1. **Neon Postgres + Prisma**: Pros: real Postgres, a copy of the database per pull request, free to
   start (1 GB, 100 compute-hours a month), then pay per use. Cons: sleeps after 5 minutes idle, so the
   first request is slower. [Plans](https://neon.com/docs/introduction/plans)
2. **Supabase Postgres**: Pros: database, auth and storage together. Cons: free projects pause after a
   week without use; Pro from $25 a month. [Pricing](https://supabase.com/pricing)
3. **Turso (SQLite)**: Pros: 5 GB free, then $4.99 a month. Cons: not Postgres, and
   [Supabase announced its purchase](https://supabase.com/blog/supabase-is-acquiring-turso) in October
   2026, so its future is unclear. [Pricing](https://turso.tech/pricing)

## Decision

Option 1. Neon in AWS US East (`us-east-1`), added through Vercel's Neon integration. Prisma owns the
schema, migrations and typed queries. Local work and CI use plain Postgres 17 in a container.

## Consequences

- Leaving Neon means moving a normal Postgres database.
- Migrations run in the Vercel build, before the new code goes live. Each one must also work with the
  version already running: add first, remove in a later release.
- Preview databases are copies of the production database. That is fine while it holds no user data and
  has to be settled before real users: see [deploy.md](../deploy.md#before-real-users).
- Neon Free allows 10 branches per project, and preview branches live as long as their Vercel
  deployment.
