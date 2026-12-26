# 0031. Assistants sign in with Clerk

- **Status:** accepted (replaces the access part of [ADR 0014](0014-assistant-access.md))
- **Date:** 2026-12-26
- **Deciders:** Andrés; the developer agent, unattended (codemaxxing)

## Context

Renters want to connect Claude and ChatGPT to `/api/mcp` without copying a key (#151). [ADR 0014](0014-assistant-access.md)
chose a copied Bearer key because Clerk was not set up yet, and noted to revisit it once Clerk is in place.

## Options

1. **Keep only the copied key**: Pros: no OAuth setup. Cons: assistants that require OAuth can't connect, and
   renters have to copy a secret.
2. **Clerk OAuth with `@clerk/mcp-tools`**: Pros: helper utilities. Cons: not installed, reports calls to Clerk by
   default, and adds a feedback tool.
3. **Clerk OAuth checked directly in `src/server/auth`**: Pros: no extra dependency, minimal `openid` scope, no
   reporting or feedback tool, exact audience check in our code, and immediate revocation check. Cons: every MCP
   call depends on Clerk's verification API.

## Decision

Option 3. Clerk is the OAuth authorization server; `/api/mcp` remains the single MCP server.

- **Configuration:** access opens only when `ASSISTANT_ACCESS === "on"`, Clerk is configured, and `ASSISTANT_URL`
  is a valid public `/api/mcp` URL (https, or http on localhost/127.0.0.1, with no query or hash). The resource
  metadata at `/.well-known/oauth-protected-resource/api/mcp` and every link use `ASSISTANT_URL`, never the
  request's host.
- **Verification on every call:** `verifyAssistantToken` calls `(await clerkClient()).idPOAuthAccessToken.verify(token)`
  with only the token, after a local shape check (at most 4,096 characters, either `oat_…` or three base64url
  parts). It validates the response with Zod (`subject` starts with `user_`, non-empty `clientId`, `revoked` and
  `expired` false) and matches `aud` exactly against `ASSISTANT_URL`. Clerk 400/404 mean 401; other errors return
  503 with `Retry-After` and no charge.
- **Disconnect and deletion state:** `connected_assistants` stores each account's clients with `disconnectedAt`
  and `lastUsedAt` (updated at most every 5 minutes). Disconnecting keeps the row so renewed tokens stay refused
  (403 pointing to `/cuenta`). `deleted_accounts` stores `accountMark(ownerId)` (SHA-256 hash); `deleteAccountData`
  empties `connected_assistants` and upserts the mark in the same transaction, and both `admitAssistant` and
  `grantStartingCredits` refuse accounts with a mark inside their write transactions.
- **Self-declared name:** after an `initialize` request, the client name is cleaned (control characters stripped,
  trimmed, at most 60 characters) and saved on the existing row without fetching any client document.
- **Proxy:** `/api/mcp` and `/.well-known/oauth-protected-resource/api/mcp` skip `clerkMiddleware()` so Clerk
  doesn't verify opaque tokens twice.
- **Transition:** existing `encaja_` copied keys keep working until the account UI story removes them.

## Consequences

- A Clerk outage makes `/api/mcp` return 503 with no charge instead of accepting revoked tokens.
- A local run needs Clerk keys and `ASSISTANT_URL` to enable assistant access.
- Real Claude and ChatGPT sign-in remains gated on setting up Clerk and running the `[keys]` check in #151.
- The `connected_assistants` table enables the account page (#155) to list, disconnect, and allow assistants.
