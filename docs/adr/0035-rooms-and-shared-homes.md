# 0035. Rooms and shared homes

- **Status:** accepted
- **Date:** 2026-12-26
- **Deciders:** the planner and developer agents, unattended (codemaxxing); Andrés confirms or reverts it

## Context

encaja only knew whole homes. A renter who asked for a "depa de roomates" was told it couldn't be used (#90).
extracto finds rooms, but its view `encaja_homes_v1` (ADR 0019) leaves them out. A room is cheaper than a whole
home and states less: its listing seldom gives the area or the maintenance, and the home's bedrooms aren't the
room's. Ranked together with today's rules (ADR 0021), a cheap room could win a whole-home search, and an equal
room would lose in a search for either.

## Options

1. **Add rooms to `encaja_homes_v1` with a column for the kind**: Cons: the encaja already running would show
   rooms as whole homes until it is updated.
2. **Make the kind one more need, "obligatorio" or "deseable"**: Cons: a "deseable" kind mixes rooms into
   whole-home results, and every place that handles needs would have to treat it as a special case.
3. **A separate view, and the kind as a filter before ranking.**

## Decision

Option 3.

- extracto publishes rooms in their own view, `encaja_rooms_v1`. encaja reads it only when a search accepts
  rooms, so a problem with it never affects a whole-home search. In a search that reads both views, one that
  fails makes extracto unavailable, with the rules of ADR 0021.
- Needs get an optional `homeKind`: `room` or `either`. Without it, the search is for a whole home. That is
  never stored as a value, so needs saved before keep the same request and a paid list stays paid.
- A listing's kind is `whole_home`, `private_room`, `shared_room`, `shared_unclear` or not stated. Listings of
  another kind are removed before ranking and aren't counted as excluded. One with no stated kind is treated as
  a whole home, as before, and is left out of a room search.
- A room has no bedrooms: they are neither kept nor checked. In a search for either, the minimum area isn't
  checked, because it describes a whole home.
- For the order only, a room that doesn't state its maintenance costs its rent, without the extra 25% of the
  maximum added to a whole home, and a "deseable" number of bedrooms counts as met. The cost shown stays incomplete (ADR 0005).
- A room is never offered as a duplicate of another room or of a whole home.
- A search that accepts rooms also returns how many whole homes fit in the same districts, and how many homes of
  the kind asked for fit in the other ones.
- Who the advertiser rents to, such as "solo mujeres", is the advertiser's condition. encaja never asks the
  renter's gender.

## Consequences

- No database migration: the new facts of a stored listing read as not stated.
- Whole-home searches give the same homes in the same order.
- The chat's contract number goes up, so a page left open asks to be reloaded.
- Once a room search is saved, a version from before this decision rejects those needs. Fix forward instead of
  rolling back.
