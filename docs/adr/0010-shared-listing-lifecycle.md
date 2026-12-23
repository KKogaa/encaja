# 0010. Shared listings: how a permission ends

- **Status:** accepted
- **Date:** 2026-12-23
- **Deciders:** the developer agent, unattended; Andrés confirms or reverts it

## Context

An agency must be able to take its rentals back (#20), and a permission can have an end date. ADR 0009
records the permission but not its end. An import only adds and updates listings.

## Options

1. **Delete the listings**: simple to read. Cons: it can't be undone and loses what was shared.
2. **Keep the rows and filter them out when read**: the permission says when it ended, and an expiry needs
   no scheduled job. Cons: every read has to apply the filter.

## Decision

Option 2. `listing_sources` gets `withdrawnAt` and an optional `expiresOn`, a calendar date in Lima whose
day is still valid. A permission is active when it isn't withdrawn and `expiresOn` is empty or not past.
`getActiveSharedListings` is the module's only read of shared listings, so a match can't skip the filter.

A permission that ended takes no import and doesn't start again. A listing that a file leaves out stays
active, because a partial or broken file looks the same as a removal.

## Consequences

- No job has to run on the expiry day.
- #21 reads shared listings through `getActiveSharedListings`.
- Taking one listing back means withdrawing the whole source. A renewal after the end, removing single
  listings and deleting a source's data need their own decision.
- A version from before this change ignores both columns, so withdraw only once it's no longer running.
