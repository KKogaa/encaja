# 0041. A home's code can change

- **Status:** accepted; amends [ADR 0016](0016-match-alerts.md), [ADR 0019](0019-reading-extracto-homes.md) and [ADR 0029](0029-comparison-keeps-shared-homes-by-id.md)
- **Date:** 2027-01-02
- **Deciders:** the developer agent, unattended (codemaxxing); Andrés confirms or reverts it

## Context

The same home can be advertised on several sites. extracto will join those adverts into one home and show it under one
of their codes. A join can also be undone. encaja keeps home ids in paid comparisons, sent alerts and the assistant's
saved results. Without the other codes, a joined home would look gone in all three, and could be charged or alerted again.

extracto will publish `encaja_home_codes_v1` (`code`, `current_code`): one row for each home now shown under another
code.

## Options

1. **Rewrite the stored ids when homes are joined.** Cons: an undo can't restore them, and a paid request would change.
2. **Keep the stored ids and translate them when they are read.** Cons: one more read where an old id may appear.

## Decision

Option 2. Stored ids never change. Rentals, rooms and homes for sale follow the same rules:

- **Paid comparisons** open under their stored request, whichever codes are asked for, so they aren't charged again. If
  their homes are now one, the table has one column. This is the only way to compare a single home.
- **New comparisons** where two chosen homes are now one are refused, even with other homes in them. The page says why
  and nothing is charged: nobody pays for fewer homes than they chose.
- **Alerts** treat a home as sent if its stored or its current id was sent. The codes of the sent and the listed homes
  are read once per run, after the homes, so a join between the two reads doesn't send a home again. Each earlier alert
  shows a joined home once; two alerts that each had one of its codes both keep it.
- **The assistant's saved results** are gone only if the current id is missing too.
- **Photos** are looked up by the code in the address, then by the current code. One found by the current code has both
  codes' cache tags, so removing either removes it.

No view means no old codes, so this can be released before extracto has it. Any other failed read, or a row that can't
be read, means unknown: comparisons with extracto's homes are unavailable and charge nothing, the alert run is skipped,
earlier alerts say that homes couldn't be loaded, and the photo answers 503. Comparisons with only own listings still
never read extracto.

The codes are read before the credit transaction, never inside it ([ADR 0018](0018-turso-database.md)).

## Consequences

- This version must be live before extracto joins any home.
- After an undo, the separated home counts as a new one: if it was only known by the joined home's code, it can be sent
  in an alert or compared for a credit.
- Two alert runs that overlap while a home is joined could still send it twice, because each run reads the codes once.
  Runs must not overlap.
- The view must stay small enough to read often: it lists only homes whose code changed.
- A new table that stores home ids has to translate them when it reads them.
