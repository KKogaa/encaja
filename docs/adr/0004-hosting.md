# 0004. Vercel in US East

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** Andrés

## Context

We want a preview per pull request and nothing to operate. The database is in AWS US East. [Product brief and backlog](https://github.com/users/KKogaa/projects/10) (private board).

## Options

1. **Vercel**: Pros: built for Next.js, previews and rollback included. Cons: the free Hobby plan allows
   only [personal or non-commercial use](https://vercel.com/legal/terms); Pro is
   [$20 a month](https://vercel.com/docs/plans/pro-plan) with $20 of usage included.
2. **Fly.io**: Pros: ordinary containers, about $9 a month with a small Postgres. Cons: we build
   previews, rollback and monitoring ourselves.
3. **Cloudflare Workers**: Pros: cheap, close to users. Cons: 10 ms of CPU per request on the free plan
   and an adapter between Next.js and the platform.

## Decision

Option 1. Functions run in Washington, D.C. (`iad1`), next to the database. We start on Hobby and move to
Pro **before** selling or promoting anything.

## Consequences

- Merging to `master` deploys to production. Rolling back code is one click; migrations don't roll back.
- Requests from Lima cross to the US once, and database calls stay local to the region.
- GitHub Actions checks the code; Vercel builds and deploys it. CI holds no deployment secrets.
