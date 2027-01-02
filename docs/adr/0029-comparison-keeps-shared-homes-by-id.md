# 0029. A comparison keeps shared homes by id

- **Status:** accepted; amended by [ADR 0041](0041-home-codes-can-change.md)
- **Date:** 2026-12-26
- **Deciders:** the planner and developer agents, unattended (codemaxxing); Andrés confirms or reverts it

## Context

ADR 0011 says a comparison is paid for by its homes, and comparing them again is free, also after a
correction. `/comparar` used to accept only the renter's own listings, whose ids are cuids stored in
`credit_results.request` as a sorted comma-separated list. Shared homes from imported sources and extracto
(#141) also need to be compared, and their codes can contain commas.

## Options

1. **Keep shared homes by id only, and read their facts live**: Cons: if a shared home is withdrawn or its
   permission ends, a paid comparison that included it can't show it again unless it comes back.
2. **Save a copy of each home's facts when paying**: Cons: needs a new table and migration, and would keep
   showing a home after its owner withdraws it or its permission ends.

## Decision

Option 1. `credit_results.request` stores encoded ids (`encodeURIComponent`, sorted and joined by `,`),
matching how alerts keep shared homes by id. Own listing ids (cuids) do not change under encoding, so
comparisons already paid stay paid.

In an account, missing homes are checked before any reservation or charge:

- If all homes exist, compare them with today's facts (1 credit the first time, free afterwards).
- If any shared home is gone, withdrawn, or its source doesn't allow paid use, refuse with `homes_gone`,
  name the homes, charge nothing, and keep any existing payment row so it is free again if the home returns.
- If an extracto home is missing because extracto can't be read and no other home is gone, refuse with
  `homes_unavailable` and charge nothing.
- If an own listing is missing or belongs to someone else, return 404 and charge nothing.
- A comparison with only own listings never reads extracto.

The picker offers own listings (newest first), shared homes in the renter's paid options, and shared homes
from comparisons already paid that are still available.

## Consequences

- No new table and no migration.
- A withdrawn home is never shown from a stale snapshot.
- A paid comparison stays free if a temporarily missing home returns.
- Comparing only the remaining homes is a different set and costs a credit.
