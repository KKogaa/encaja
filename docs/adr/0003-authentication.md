# 0003. Clerk for sign-in

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** Andrés

## Context

People need an account to keep, export and delete their data. Building sign-in ourselves adds security
work that doesn't set the product apart. [Product brief and backlog](https://github.com/users/KKogaa/projects/10) (private board).

## Options

1. **Clerk**: Pros: hosted sign-in, sessions and account management; free up to 50,000 monthly retained
   users, Pro $25 a month. Cons: user records live with a third party; production needs our own domain
   and Google credentials. [Pricing](https://clerk.com/pricing)
2. **Better Auth in our database**: Pros: free, data stays with us. Cons: we own email delivery, abuse
   protection and upgrades.
3. **Neon Auth**: Pros: next to the database, 60,000 monthly users free. Cons: ties accounts to the
   database provider and is newer.

## Decision

Option 1. Only `src/server/auth` and the Next.js wiring (`src/proxy.ts`, `src/app/layout.tsx`) import
Clerk. Everything else calls `requireUser()` and stores the returned id as an indexed `ownerId`.

Without Clerk keys the app still runs: public pages work and `requireUser()` denies access. Under
`pnpm dev`, `AUTH_DEV_USER_ID` stands in for a signed-in account; built apps ignore it.

## Consequences

- Replacing Clerk changes one folder and the wiring, plus a user migration.
- Sign-in pages, data ownership and account deletion belong to #9. Deleting an account must remove the
  Clerk user and our rows.
- We need a domain before the first real user.
