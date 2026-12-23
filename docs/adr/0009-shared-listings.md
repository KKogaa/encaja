# 0009. Shared listings: a permission record and an operator command

- **Status:** accepted
- **Date:** 2026-12-23
- **Deciders:** Andrés

## Context

Agencies share rentals with permission (#19). ADR 0001 requires every source to record what its owner
allows. There are no agency accounts or admin roles, and the existing `listings` table holds one renter's
private listings.

## Options

1. **Rows in `listings` with no owner**: one table. Cons: every private query then depends on an owner that
   may be empty, and the running version expects one.
2. **Separate tables for the permission and the shared listings**: private data stays as it is. Cons: a
   match has to read two tables.

For loading: a public upload would need accounts and roles; a command run by the operator needs neither.

## Decision

Option 2 and the command. `listing_sources` is the permission record: who shares, where the written
permission is kept, its date, and whether photos, paid use and assistant access are allowed (off by
default). `shared_listings` belongs to a source and is keyed by the owner's code.

## Consequences

- No permission record, no import: the foreign key enforces it too.
- #20 adds the end of a permission and the life cycle of listings; #21 reads both tables for a match.
- A use that needs photos, payment or an assistant has to check the source's flags.
- The command runs through `tsx`, because Node alone doesn't resolve the `@/` paths.
