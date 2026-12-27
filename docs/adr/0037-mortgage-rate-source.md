# 0037. Mortgage rate: the SBS average, set by configuration

- **Status:** proposed
- **Date:** 2026-12-26
- **Deciders:** the developer agent, unattended (codemaxxing); Andrés confirms or reverts it

## Context

A home for sale shows an optional monthly mortgage estimate (#184). It needs an interest rate with a known
source and date. An old rate would give a misleading amount. encaja doesn't fetch anything it has no
permission for.

## Options

1. **Fetch the rate from the SBS site.** It stays current by itself, but it is a live read of a page we have
   no confirmed permission to read by machine.
2. **A person copies the published average into the configuration.** No fetching; someone has to update it.
3. **A fixed rate in the code.** It goes stale unnoticed and needs a release to change.

## Decision

Option 2, with the Superintendencia de Banca, Seguros y AFP (SBS) average mortgage rate as the proposed
source.

- `NEXT_PUBLIC_MORTGAGE_RATE_PEN` and `NEXT_PUBLIC_MORTGAGE_RATE_USD` hold the effective annual rate in percent,
  one per currency, because mortgages in soles and dollars have different averages.
- `NEXT_PUBLIC_MORTGAGE_RATE_DATE` holds the date the SBS gives for those figures (`YYYY-MM-DD`).
- **Staleness limit: 45 days** after that date. This allows a monthly update with two weeks of slack.
  `NEXT_PUBLIC_MORTGAGE_RATE_MAX_AGE_DAYS` changes it.
- With no rate for the price's currency, no valid date, a date in the future or an outdated one, no estimate
  is shown.
- The amount is computed by a pure function: equal monthly payments, with the monthly rate derived from the
  effective annual rate. It is labelled "referencial", is never called an offer or a TCEA, asks for no
  income and never changes the ranking.

## Consequences

- Somebody updates the three variables and redeploys at least every 45 days, or the estimate disappears.
  The values are public and built into the pages.
- The estimate leaves out insurance, appraisal, bank fees, notary and registry costs and alcabala, and says so.
- To confirm before it ships: the source and its reuse conditions (including whether the screen has to name
  the SBS), which SBS table to copy, and the wording on screen.
