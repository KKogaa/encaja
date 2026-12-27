# 0036. Extracto's homes for sale: read from their own view and permission

- **Status:** accepted
- **Date:** 2026-12-26
- **Deciders:** the developer agent, unattended (codemaxxing); Andrés confirms or reverts it

## Context

encaja only knew rentals (whole homes and rooms). People also want to find homes to buy (#174, #175), and
extracto publishes them in a separate view, `encaja_sales_v1`. A sale price is a total purchase price, orders
of magnitude larger than monthly rent. Mixing the two would break ranking, cost estimates, and trust.

## Options

1. **Add sale rows to `encaja_homes_v1` with a listing-type column.** Cons: running rental versions would
   treat sale prices as rent until upgraded.
2. **Store the sale price in `Facts.rent` with a flag.** Cons: any caller that forgets to check the flag
   displays or computes a sale price as monthly rent.
3. **Separate view (`encaja_sales_v1`), separate fact type (`SaleFacts`), and separate permission record (`extracto-sales`).**

## Decision

Option 3.

- **View:** `readExtractoSales()` in `src/modules/extracto-homes/data.ts` reads named columns of
  `encaja_sales_v1` using the existing read-only extracto libSQL connection and timeout rules of
  [ADR 0019](0019-reading-extracto-homes.md). It does not fall back for equipment columns (`fridge`,
  `washing_machine`), which belong only to rentals.
- **Fact type:** `SaleFacts` in `src/modules/listings/sale-facts.ts` is its own Zod schema and type with
  `salePrice` and no `rent` field. A sale price can never enter `Facts.rent` or monthly cost.
- **Missing or invalid sale price:** when `sale_price_amount` is missing, non-positive, or not a valid
  number, or when `sale_price_currency` is not `PEN`, `USD`, or null, `salePrice` parses as `null` (unknown)
  and is never guessed.
- **Permission record:** homes for sale use their own `ListingSource` id, `extracto-sales`, separate from
  the rental `extracto` record. It ships off (no row seeded). `getActiveExtractoSales({ use })` checks that
  record (active and allowed for `free`, `paid`, or `assistant`) before reading `encaja_sales_v1`.
- **Isolation and failure:** `getActiveSharedListings` is unchanged and never reads `encaja_sales_v1`, so
  renters cannot receive a home for sale in ranking, alerts, comparison, or the assistant. If
  `encaja_sales_v1` is unavailable, `getActiveExtractoSales` returns `salesUnavailable: true` so a purchase
  search can report the failure and charge nothing; rental searches continue unaffected.

## Consequences

This amends:

- [0019](0019-reading-extracto-homes.md): the extracto module reads a third view, `encaja_sales_v1`, with
  the same connection, timeout, and logging rules.
- [0021](0021-ranking-extracto-homes.md): homes for sale are gated by a separate `extracto-sales`
  permission record and read through `getActiveExtractoSales`, not `getActiveSharedListings`.

No database migration is needed, and nothing visible changes until ranking and screens for buying are
built (#176, #177).
