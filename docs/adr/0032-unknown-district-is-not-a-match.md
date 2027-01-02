# 0032. A shared home with no known district is not a match

- **Status:** accepted; amends [ADR 0005](0005-ai-provider-and-models.md) and [ADR 0021](0021-ranking-extracto-homes.md); extended by [ADR 0044](0044-rank-near-a-place.md)
- **Date:** 2026-12-26
- **Deciders:** Andrés

## Context

A must-have with an unknown fact stays a possible match, marked "por confirmar". For the district, this offered a
home outside Lima, with no district stated, to a renter who asked for San Isidro.

## Options

1. **Keep unknown districts as "por confirmar"**: Cons: the home can be anywhere.
2. **Exclude every home with no known district**: Cons: it hides listings the renter added themselves.
3. **Exclude shared homes with no known district, keep the renter's own.**

## Decision

Option 3. When districts are "obligatorio", a shared home (whole home or room) whose district is unknown is not
ranked, counted or shown as a match, and counts as excluded by the district. A listing the renter pasted stays
"por confirmar": they chose it. Other unknown must-haves don't change. A stated district that encaja doesn't cover
already fails the district.

## Consequences

- Shared homes whose source states no district are only shown when the renter's districts are "deseable".
- The district is still never guessed.
