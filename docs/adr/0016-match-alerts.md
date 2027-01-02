# 0016. Alerts for new matches

- **Status:** accepted; amended by [ADR 0035](0035-rooms-and-shared-homes.md), [ADR 0041](0041-home-codes-can-change.md) and by #180 (below)
- **Date:** 2026-12-23
- **Deciders:** the developer agent, unattended; Andrés confirms or reverts it

## Context

Renters want to know when a new listing meets their must-haves (#22), and pay 1 credit only when one does.
There is no email provider and no scheduler. An alert spends credits while the renter isn't there, so it needs
a limit and can't charge twice.

## Options

For the limit:

1. **A limit for each day**, like the assistant's (ADR 0015): Pros: one idea to learn. Cons: 1 credit a day is
   already 30 a month, and a renter thinks of alerts by what they add up to.
2. **A limit for each month**: Pros: the number is the most it can cost. Cons: a busy week can use it up.

For a paid digest: save the listings' facts, or only their ids. Facts would stay visible after a source is
withdrawn (ADR 0010).

## Decision

A monthly limit, and ids only.

- **An alert is a digest inside the app**, on `/alertas`. There is no email or other notice.
- **What counts:** active shared listings whose source allows paid use, with every must-have met. An unknown
  one doesn't count, so an incomplete monthly cost doesn't meet a must-have budget. A search with no
  must-have gets no alert.
- **New means not sent to that account before.** An edited listing isn't new. The first check can therefore
  include listings that were there before alerts were turned on.
- **Cost:** 1 credit for each digest, whatever number of homes it has, through `deliverResult` (ADR 0011). It
  makes no AI call.
- **Limit:** 1, 2, 3, 5 or 10 credits a month, in Lima's calendar; 3 is preselected. Turning alerts off and on
  doesn't reset it.
- **Once only:** the charge, the digest and its homes are saved in one transaction under the account's lock.
  The limit and the homes already sent are read again there. The key of `alerted_homes` (account and home) is
  the last guard.
- **The check is a command,** `pnpm alerts`. Running it again is safe. One account's error doesn't stop the
  others.
- **Off by default:** `MATCH_ALERTS=on` opens the screen and lets the command run.

`deliverResult` now takes the caller's own limit, which the assistant and alerts both use.

## Consequences

- Nobody gets an alert until someone runs the command. Scheduling it is a later decision.
- A renter has to open the app to see a digest.
- A digest shows today's facts. A home that was withdrawn, or now breaks a must-have, is counted but not shown.
  Its credit isn't returned. One that no longer states a must-have stays, marked "Por confirmar".
- Balcony, parking, pets and furnished are read from listings since #81, fridge and washing machine since #150. While
  one is a must-have, only homes that state it can arrive.
- Rooms and shared homes (#90, ADR 0035): alerts also read extracto's rooms view and filter homes by the kind
  asked for before assessing, so whole-home needs never get a room alert and room needs never get a whole-home
  alert. If either view fails while alerts read both, extracto is unavailable and no alert is sent until the
  next run. A room that only lacks maintenance still gets no alert while budget is a must-have.
- Homes for sale (#180): a search to buy gets alerts for homes for sale only, read from `encaja_sales_v1` under
  the `extracto-sales` permission with paid use ([ADR 0036](0036-reading-extracto-sales.md)). A sale digest saves
  the purchase needs and the ids, shows the total price and follows the same cost, limit and once-only rules.
- A check reads rentals and sales before any account. If either can't be read, nothing is sent or charged until
  the next run, so an unreadable sales view also delays rental alerts.
- No migration. A version from before #180 can't read a sale digest, so rolling back after one is sent breaks
  that account's `/alertas`.
