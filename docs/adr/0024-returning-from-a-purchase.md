# 0024. A purchase remembers where it started

- **Status:** accepted; extends [ADR 0012](0012-buying-credits.md) and [ADR 0023](0023-mercado-pago.md)
- **Date:** 2026-12-26
- **Deciders:** the developer agent, unattended; Andrés confirms or reverts it

## Context

A renter who runs out of credits leaves the shortlist, the comparison or the alerts to buy, pays on the
provider's page and comes back to `/compras/<id>`. That page has to lead back to where they were (#111), and
the notice that adds the credits can arrive after them.

## Options

1. **Keep the path with the purchase**: Pros: works in another tab or device and on later visits; nothing
   extra goes to the provider. Cons: one more column.
2. **Put it in the return URL**: Pros: no schema change. Cons: lost when the purchase is opened from
   `/cuenta`, and the provider sees it.
3. **Keep it in the browser**: Pros: no schema change. Cons: lost when the payment app opens another browser.

## Decision

Option 1: `/creditos?volver=<path>` is saved in the nullable column `purchases.returnPath`.

- **Only our own screens.** The path is one of `/opciones`, `/comparar`, `/alertas` and `/cuenta`, compared
  whole. Anything else is dropped and the purchase goes on. It is checked when it is saved and when it is read.
- **It only navigates.** The return never adds or spends a credit: only a verified notice adds them.
- **The pending page asks for the status alone,** every 5 s for 24 times and then every 30 s, never while the
  tab is hidden. It reloads its content only when the status changed. Reloading each time would leave the
  page for the browser's error screen whenever the connection drops.

## Consequences

- The migration only adds a column, so the version already running keeps working. Older purchases lead to
  `/opciones`.
- A new screen that sells credits has to be added to the list.
- The path isn't kept while signing in on `/creditos`.
