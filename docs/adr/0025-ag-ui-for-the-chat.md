# 0025. AG-UI events for the chat, with only its core package

- **Status:** Accepted; amended by [ADR 0027](0027-the-model-runs-the-chats-search-through-a-tool.md)
- **Date:** 2026-12-26
- **Deciders:** the developer agent, unattended; Andrés confirms or reverts it

## Context

The start page answers a message with what was understood and then the homes. That takes seconds, so the answer
arrives in parts. We want a documented event format instead of our own, an address that survives a deployment
(a Server Action's doesn't) and a way to ask one question and continue.

AG-UI is an open protocol for that: a POST with the run's input, answered by typed events over SSE. Checked on npm
on 2026-12-26: every package is at 1.0.8, MIT (compatible with our AGPL-3.0-only), protocol version "1.0".

## Options

1. **@ag-ui/core only.** Types, event names and Zod schemas. No runtime dependencies; 1.15 MB installed.
   - Pros: our browser code imports only `EventType` (366 B gzip) and types. The schemas (30.6 kB gzip) stay in tests.
   - Cons: we write the SSE encoder and reader, about 60 lines.
2. **@ag-ui/client and @ag-ui/encoder.**
   - Pros: ready-made `HttpAgent`.
   - Cons: `HttpAgent` is 85.7 kB gzip on our first page and brings rxjs and protobuf. For SSE the encoder does one
     line of work and brings protobuf too.
3. **CopilotKit.**
   - Cons: a chat interface with model-written text, which ADR 0008 rules out, and more weight.
4. **Our own events, or a Server Action.**
   - Cons: an undocumented format; or no partial answers, and "unknown action" after each deployment.

## Decision

Option 1, pinned to 1.0.8.

- **Server:** the route `POST /api/chat` (Node.js runtime) reads the message, chooses shared homes and, in an account, charges.
  It writes the events.
- **Browser:** sends the message, reads the events and, signed out, ranks the shared homes with the listings saved in
  that browser, which are never sent.
- **Events used:** RUN_STARTED, STEP_STARTED, STEP_FINISHED, STATE_SNAPSHOT, RUN_FINISHED, RUN_ERROR. A question is
  RUN_FINISHED with an interrupt, answered with `resume`. No TEXT_MESSAGE events: code writes the sentences.
- **Input:** only the last message with role `user` is read. Other roles are ignored.
- **Versions:** the page sends a contract number. A different one gets HTTP 409 and the page asks to reload.
- **Needs are saved once understood,** without the form step. The conversation isn't stored.
- **Limit:** the endpoint is public and each message is paid, so the app counts messages per visitor in the database.
  The visitor is an HMAC of the IP address; the address itself is never stored or logged. Counts are deleted once expired.

## Consequences

- A test checks every event against the protocol's own schemas.
- Raising the package version means reading its changelog; it is new and moves fast.
- Changing the shape of the input or of the state means raising the contract number.
- Limiting takes one short database write per message. If it fails, the message isn't read.
- Existing public Server Actions still have no limit of their own.
