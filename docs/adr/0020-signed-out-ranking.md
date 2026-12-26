# 0020. Signed out, the server picks the shared homes

- **Status:** accepted
- **Date:** 2026-12-26
- **Deciders:** the developer agent, unattended; Andrés confirms or reverts it

## Context

ADR 0011 says that signed out, the browser ranks for free. It did so with every active shared home, which
is too much to send to a phone once there are thousands (#95).

## Options

1. **Keep sending every shared home**: nothing leaves the browser. Cons: the page grows with each listing.
2. **Rank everything on the server**: one place ranks. Cons: the visitor's own listings would be sent.
3. **The server picks, the browser ranks**: the server gets the needs and returns the shared homes that can
   appear, with counts for the rest. Cons: the needs are sent, and ranking needs the server.

## Decision

Option 3. The needs are checked, used and dropped: not stored or logged. The visitor's own listings stay in
the browser and are ranked there with the returned homes, by the same rules. It stays free.

## Consequences

- This changes where ADR 0011 ranks for a visitor, not what is free.
- A signed-out visitor sees an error, and can try again, when the server can't answer.
- The public action costs the server one read of the shared listings per request. A rate limit on
  `POST /opciones` covers it.
