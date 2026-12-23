# 0011. What a credit pays for

- **Status:** accepted
- **Date:** 2026-12-23
- **Deciders:** the developer agent, unattended; Andrés confirms or reverts it

## Context

A renter pays only for useful results (#23), and the site and assistants (#26) share one balance. ADR 0007
sets an append-only ledger. The shortlist and the comparison were ranked in the browser, where a charge
can't be enforced.

## Options

1. **Write the charge first and refund it on failure**: Cons: a crash keeps the credit, and the ledger fills
   with refunds of charges nobody saw.
2. **Reserve, then charge on delivery**: Cons: one more table, and reservations need an end.

## Decision

Option 2. `deliverResult` in `src/modules/credits` is the only way to spend. A reservation is not a ledger
entry: it holds the credit for a minute at most, and it goes when the run ends. The charge is written just
before the result is handed over. A lock per account makes simultaneous runs wait for each other.

- **A shortlist** is paid for by its needs. New, corrected or withdrawn listings update it for free. The last
  one paid for includes 3 changes of needs.
- **A comparison** is paid for by its homes. Comparing them again is free, also after a correction.
- **Accounts only.** The server ranks and compares for an account. Signed out, the browser does it for free.
- **Shared listings** count in an account only if their source allows paid use (ADR 0009).

## Consequences

- One credit covers a search for as long as its needs stay the same.
- An account can see fewer shared homes than a signed-out visitor.
- An assistant calls `deliverResult` with its own work and gets the same rules.
- A new account after deleting one gets starting credits again.
