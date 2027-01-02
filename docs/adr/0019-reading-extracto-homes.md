# 0019. Extracto's homes: read directly from its database

- **Status:** accepted; amended by [ADR 0028](0028-photos-through-encaja.md), [ADR 0035](0035-rooms-and-shared-homes.md) and [ADR 0041](0041-home-codes-can-change.md)
- **Date:** 2026-12-26
- **Deciders:** Andrés chose direct reading on 2026-12-25; the developer agent wrote the rest

## Context

extracto, a sibling project, collects rentals from sites that gave permission and keeps them in its own
Turso database. encaja should match them against a renter's needs (#94, #96). extracto publishes the view
`encaja_homes_v1` for this; its columns and rules are documented in extracto's storage service.

## Options

1. **A CSV export and encaja's import** ([ADR 0009](0009-shared-listings.md)). Pros: no access to another
   database. Cons: a person has to run it, and a withdrawn permission or a gone home stays until the next one.
2. **Copy the homes into encaja's database on a schedule**: matches don't depend on extracto. Cons: a job, a
   second copy of the data, and the same delay.
3. **Read the view on each request.** Pros: a withdrawn permission is respected at once, and there is nothing
   to synchronize. Cons: encaja holds a token for another project's database.

## Decision

Option 3, in `src/modules/extracto-homes`, with its own `@libsql/client` connection at the version of
[ADR 0018](0018-turso-database.md), not Prisma: the schema isn't encaja's and encaja never migrates it. It
reads named columns of that view and nothing else, without a cache.

- **What the token can read.** Turso tokens don't stop at a view: it reads extracto's whole database, read
  only. That database holds no contacts and no raw pages. Use a read-only database token, in production only.
- **Failure.** No answer within 5 seconds, a refused token or a missing view give "unavailable", never an empty
  list. Without both settings the answer is "not connected" and no call is made. A row encaja can't accept is
  left out and only counted in the log. Logs never hold the address, the token or a home.

## Consequences

This changes three earlier decisions, only for extracto's homes:

- [0009](0009-shared-listings.md): they aren't imported or stored in `shared_listings`, and the permission
  record that decides what is visible is extracto's.
- [0010](0010-shared-listing-lifecycle.md): extracto's view drops homes without a current permission or not
  seen recently. `getActiveSharedListings` stays the only read of the shared listings encaja stores.
- [0018](0018-turso-database.md): the app opens a second libSQL connection, outside Prisma, to a database it
  doesn't migrate.

A breaking change in extracto arrives as `encaja_homes_v2`, so both can exist while encaja moves. A match can
wait up to 5 seconds when extracto doesn't answer. Paid and assistant use of these homes stay off unless every
site's owner allows them (#96).
