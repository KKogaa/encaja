# 0038. Extracto's new projects: their own view, permission and list

- **Status:** accepted
- **Date:** 2026-12-26
- **Deciders:** the developer agent, unattended (codemaxxing); Andrés confirms or reverts it

## Context

extracto reads new building projects and publishes them in `encaja_projects_v1` (#174, #183). A project is
not a home: its price is a "from" price and its area and bedrooms are ranges.

## Options

1. **Treat a project as a home for sale.** Cons: the "from" price would rank as one unit's price and ranges
   would be read as facts.
2. **Own view, fact type, permission record and list.** Cons: more code.

## Decision

Option 2.

- `getActiveExtractoProjects()` reads named columns of `encaja_projects_v1` with the connection and timeout
  of [ADR 0019](0019-reading-extracto-homes.md), only with an active `extracto-projects` permission record
  that shows its data for free. It ships off (no row seeded).
- Projects have their own facts (`projectFactsSchema`) and matching. They are listed apart from homes,
  cheapest first, with no rank number. A range with one end stated is unknown.
- They are free to see: a project is never part of a paid list, so the paid and assistant settings of the
  record are not used yet. Nothing about a project reaches an AI model.
- A failed read affects only the projects section.

## Consequences

This amends [0019](0019-reading-extracto-homes.md), which gains a fourth view, and
[0021](0021-ranking-extracto-homes.md). No database migration is needed. To turn projects on, a person records
the `extracto-projects` permission.
