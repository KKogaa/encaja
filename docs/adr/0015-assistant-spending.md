# 0015. What an assistant can spend

- **Status:** accepted
- **Date:** 2026-12-23
- **Deciders:** the developer agent, unattended; Andrés confirms or reverts it

## Context

[ADR 0014](0014-assistant-access.md) lets a renter's assistant see matches but never pay. Renters want it to
open them too (#27). An assistant can loop, retry after a timeout or misread a request, so a mistake must have
a small, known cost.

## Options

1. **One tool that pays when it must**: Pros: less for the assistant to choose. Cons: a call that looks free
   can charge.
2. **A second tool that can pay**: Pros: `ver_opciones` stays free, and assistants can ask before the paid
   one. Cons: two tools with the same answer.

For the limit: count in the server's memory, or in the database. Memory isn't shared between instances.

## Decision

Option 2, counted in the database. This replaces "It never pays" and "One tool" in ADR 0014; the rest stands.

- **`abrir_opciones` can spend 1 credit**, through `deliverResult` (ADR 0011). It is free when nothing fits,
  when those needs are already paid or when a free adjustment covers them. It makes no AI call.
- **Daily limit per account:** 1 credit unless the renter chooses 0, 2, 3, 5 or 10 on `/cuenta`. The day is
  Lima's. Only what the assistant spent counts, including calls in progress. It is checked under the account's
  lock, before the work and again before the charge. Reconnecting doesn't reset it.
- **Retries:** with the same `id_operacion`, the saved answer comes back for 24 hours, even if the needs
  changed. Without one, the same needs within 10 minutes count as the same request. Operations belong to one
  account.
- **A saved answer says when it was saved.** It isn't shown if one of its listings was removed or its source
  no longer permits assistants. Refusals, errors and "nothing fits" aren't saved.

## Consequences

- The site can't check that the assistant asked the renter first. The limit caps the cost if it didn't.
- `assistant_results` keeps the text of answers. Expired ones are deleted when the next one is saved, and all
  of them with the account.
- `/cuenta` doesn't show which charges came from the assistant. `credit_entries.byAssistant` records it.
- Any new paid tool has to pass its call through the same limit.
