# 0014. How a renter's AI assistant gets access

- **Status:** accepted; [ADR 0015](0015-assistant-spending.md) adds a tool that can pay, within a daily limit
- **Date:** 2026-12-23
- **Deciders:** Andrés (gate, authorisation, paid calls); the developer agent, unattended, for the rest;
  Andrés confirms or reverts it

## Context

Renters want their own AI assistant to run a match (#26). It must see only their data, follow the site's
rules and leave out sources that don't permit assistants (ADR 0001). The match-quality targets of ADR 0006
still fail, and the spending limits for assistants (#27) don't exist yet.

## Options

1. **OAuth**: Pros: nothing to copy, and assistants that only accept OAuth work. Cons: needs an
   authorisation server, which means a Clerk account we don't have.
2. **A key per account, made on `/cuenta`**: Pros: works today with any assistant that accepts a Bearer key.
   Cons: the renter copies it, and whoever has it can read that renter's matches.

## Decision

Option 2, over MCP (Streamable HTTP) at `/api/mcp`, with the official SDK and no session.

- **Off by default.** Only `ASSISTANT_ACCESS=on` opens it. The targets still fail, so the gate was waived to
  build it, not to offer it.
- **One key per account.** It lasts 90 days, is shown once and is stored as a SHA-256 hash. A new one
  replaces the old one. Disconnecting or deleting the account deletes it.
- **The key decides whose data is read.** This route doesn't call `requireUser()`: a missing, unknown, expired
  or revoked key gets 401. The tool takes no input, so an assistant can't ask for someone else's data.
- **One tool, `ver_opciones`.** It ranks with the same code as `/opciones` and keeps its labels, "no indicado"
  included. Changing needs or adding listings stays on the site.
- **It never pays.** It calls `deliverResult` (ADR 0011) with payment off and makes no AI call. If the renter
  hasn't opened that result on the site, the answer sends them there.
- **Shared listings need both permissions:** paid use and assistant use. The answer always says that others may
  be on the site, without saying whether there are any.

## Consequences

- After the renter changes their needs, the first match uses one of the 3 free adjustments, as on the site.
  It never uses a credit.
- An assistant can show fewer homes, in different positions, than `/opciones`.
- Assistants that only accept OAuth can't connect. Revisit this when Clerk is set up.
- Before turning it on: the match-quality targets pass. Before it can pay: the limits of #27.
