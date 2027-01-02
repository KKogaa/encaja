# 0044. A place is a need, judged by measured distance

- **Status:** accepted; extends [ADR 0032](0032-unknown-district-is-not-a-match.md) and [ADR 0043](0043-places-from-open-data.md)
- **Date:** 2027-01-02
- **Deciders:** Andrés approved the plan; details by the developer agent, unattended (codemaxxing)

## Context

Places have positions (ADR 0043) and so do some shared homes. A search has to use both without calling a home near when
its advert gives no position, and without hiding it.

## Options

1. **A need like the others**, "Obligatorio" or "Deseable", checked by code. It fits ranking, alerts, comparison and the
   assistant. Cons: every one of them has to learn it.
2. **Only a sort order.** Simpler. Cons: a home 8 km away would stay in a list asked to be near.
3. **Turn the place into districts.** No distances needed. Cons: a district is far larger than "near", and its borders cut
   through zones.

## Decision

Option 1.

- **The need** keeps the place's id, its name, the largest distance (200 m to 5 km, 1 km by default) and its priority. A
  search needs a budget and either districts or a place.
- **Outcome:** met within the distance, broken beyond it, unknown without a position. A position the site marks as
  approximate counts as measured.
- **A home without a position** is left out, and counted, when its district lies wholly beyond the distance or a shared
  advert states none. Otherwise it stays below every near home as unconfirmed. A pasted advert always stays.
- **Order** with an "Obligatorio" place: homes known to be near first, then today's rules, then distance in steps of 500 m, then
  cost. Without a place, nothing changes.
- **Paid lists:** the key has the place's id, distance and priority, not its name, and without a place it is the one from
  before. Renaming a place doesn't charge again.
- **Homes for sale and new projects** have no measured distance yet. Their lists say that it isn't known.
- **Alerts** with an "Obligatorio" place are sent only for homes confirmed near.

## Consequences

- The places file is read only for a search with a place: about 220 ms once per server instance.
- With 5,000 homes and the longest avenue (690 points), measuring takes about 230 ms and ranking about 80 ms on a
  development machine. Ranking without a place takes the same 80 ms.
- Versions before this one can't read a saved search with a place. Once a screen can save one, don't roll back past this
  release.
- A saved search whose place id isn't in the file can't be read until the person picks another place. The script never
  drops an id (ADR 0043).
