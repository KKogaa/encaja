# 0033. Price of assistant lists

- **Status:** accepted
- **Date:** 2026-12-26
- **Deciders:** Andrés (price and separation), developer agent (implementation)

## Context

On the site, 1 credit pays for a shortlist with 3 included changes (4 lists in total), because encaja also runs
AI calls to read needs and choose each home's main reason. When a renter's AI assistant opens lists through
`/api/mcp`, encaja ranks and formats them with code only. [ADR 0015](0015-assistant-spending.md) charged the
same price as the site and shared the site's paid shortlist rows and included changes.

## Options

1. **Split credits into fractions**: Pros: an assistant list costs a decimal fraction of a credit. Cons:
   changes the unit of every balance, pack, purchase, refund and ledger row.
2. **A separate result kind where 1 credit covers more lists**: Pros: keeps whole credits, the daily limit
   in credits, existing packs and refund rules; separates assistant lists from site lists with no migration.
   Cons: lists paid through the assistant don't unlock the site's AI-written list.

## Decision

Option 2. This replaces the price sentence in [ADR 0015](0015-assistant-spending.md) ("It is free when nothing
fits, when those needs are already paid or when a free adjustment covers them"); the daily limit, retries,
saved answers and account lock stand.

- **One credit covers 10 assistant lists** (`assistantLists` in `src/modules/credits/config.ts`), the paid
  one included, for any needs. After all 10 are used, the next list costs 1 credit again.
- **Separate result kind (`assistant_shortlist`).** `credit_results.kind` is already text, so no migration is
  needed. Entry keys use `shortlist:assistant:<request>` so the prefix stays `shortlist` for versions running
  during a deploy or rollback.
- **One-way sharing.** A list already paid on the site stays free in the assistant and does not create an
  assistant row or consume a remaining assistant list. A list paid through the assistant does not open the
  site's list or give its 3 included changes, and the assistant does not use the site's included changes.
- **`ver_opciones` is look-only.** It checks whether the list is already open without calling `deliverResult`,
  so it never consumes a remaining assistant list.
- **History line.** `/cuenta` labels entries with `byAssistant` and reason `shortlist` as
  "Búsqueda de tu asistente", covering both new entries and older `shortlist:` rows charged by an assistant.

## Consequences

- Existing `shortlist` rows charged by an assistant before this change keep working on both sides with their
  original included changes.
- No credit balance, purchase, refund or daily-limit rule changes unit.
- During a deploy or rollback, older code ignores `assistant_shortlist` and still parses
  `shortlist:assistant:...` as reason `shortlist` in balance history.
- Changing the number of lists per credit only requires editing `assistantLists` in `credits/config.ts`.
