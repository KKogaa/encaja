# 0021. Extracto's homes in matches and alerts

- **Status:** accepted; amended by [ADR 0032](0032-unknown-district-is-not-a-match.md) and [ADR 0033](0033-rooms-and-shared-homes.md)
- **Date:** 2026-12-26
- **Deciders:** Andrés approved the plan; the developer agent, unattended, wrote it down

## Context

encaja can read extracto's homes ([ADR 0019](0019-reading-extracto-homes.md)), but nothing ranks them. A match
can cost a credit, so a list must not be charged when some of its homes couldn't be read.

## Options

1. **extracto's view alone decides what is shown.** Pros: one permission to maintain. Cons: encaja can't stop
   using the homes by itself, and the view says nothing about paid or assistant use.
2. **encaja also keeps a permission record for `extracto`**, like any other source. Pros: one filter for every
   home, and one command turns them off. Cons: one record covers all the sites.

For a read that fails: hide the homes silently, stop everything, or go on with the others where nothing is
charged.

## Decision

Option 2. `getActiveSharedListings` returns the imported and extracto's homes for one use: free, paid or
assistant. It reads extracto only when the `extracto` record is active and allows that use. Paid and
assistant use stay off unless every site's owner allows them.

When extracto is unavailable, the result says so, and:

- **Signed out:** the other homes are ranked.
- **Paid list:** it isn't opened. No credit or free adjustment is used. A list already paid shows its other homes.
- **Assistant:** nothing is charged or saved. A paid list, or one where nothing fits, is answered from the other
  homes and says that some are missing. A saved answer with extracto's homes isn't shown.
- **Alerts:** the run stops before the first account and exits with 1. The next run starts again.
- **Past alerts:** their unread homes are "not loaded", not "no longer available".

Not connected, or not allowed for that use, isn't a failure: the other homes are used as usual.

Rows stored under the source id `extracto` are never shown, and an import with that id is refused.

## Consequences

This amends:

- [0010](0010-shared-listing-lifecycle.md): `getActiveSharedListings` is also the only way to extracto's homes, and
  it filters by use, so its callers don't.
- [0015](0015-assistant-spending.md): a saved answer can also be held back while its homes can't be read.
- [0016](0016-match-alerts.md): a run reads the homes once for all accounts. A permission withdrawn during a run
  counts from the next one; `/alertas` checks it again when opened.
- [0019](0019-reading-extracto-homes.md): encaja's own record is needed too, not only extracto's.

One site that refuses paid use keeps it off for all of extracto's homes. Allowing it by site needs the view to
state it and a new decision. While extracto is down, nobody can buy a list, even if the other homes would do.
