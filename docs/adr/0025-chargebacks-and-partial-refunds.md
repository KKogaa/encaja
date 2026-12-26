# 0025. A chargeback removes the credits when it opens

- **Status:** accepted; extends [ADR 0013](0013-refunding-credits.md) and [ADR 0023](0023-mercado-pago.md)
- **Date:** 2026-12-26
- **Deciders:** the developer agent, unattended; Andrés confirms or reverts it

## Context

A buyer can dispute a payment with their bank, and the owner can return part of one in Mercado Pago's site. Both
were logged and changed nothing (#107). A dispute can take months, and the money is out of the seller's account
meanwhile.

## Options

1. **Remove the credits when the dispute opens, and give them back if the seller wins**: Pros: disputed credits
   can't be spent for months. Cons: a buyer who loses the dispute was without them.
2. **Remove them when the dispute settles**: Pros: one change. Cons: the credits can be spent before it does.
3. **New values in the purchase's or the refund's state**: Pros: no new table. Cons: the version already running
   can't read a value it doesn't know, so it would fail on those purchases during a deploy.

## Decision

Option 1, in a new table, `chargebacks`.

- **Removed once, down to a balance of zero at most.** If a refund already removed the credits, or completes
  during the chargeback, nothing more is removed. A refund in process stops holding credits while the purchase is
  charged back.
- **If the seller wins,** exactly what was removed comes back, once, unless a refund completed. The purchase
  returns to the state it had. That end is final: an older notice doesn't open the chargeback again.
- **While charged back,** a payment notice adds nothing and a refund can't be approved. An open one
  leaves `pnpm refunds list` until the seller wins.
- **The ledger keys start with words it already had:** `refund:<id>:chargeback` and
  `purchase:<id>:chargeback`. The running version reads the reason from the first word and fails on a new one.
  So the history says "Devolución" and "Compra".
- **A partial refund changes no credits.** The purchase keeps its date in `partiallyRefundedAt`, and
  `pnpm refunds list` shows it until a refund completes. How many credits a part is worth is the owner's policy.
- **Mercado Pago's states:** `charged_back` with `in_process` or `settled` is a chargeback, with `reimbursed`
  it ended in the seller's favour. Any other detail is logged and changes nothing.
- **Chargeback notices may name the case instead of the order.** Then the order's id comes from the notice's body,
  which the signature doesn't cover. It only says which order to read: the state still comes from the API. This is
  the one exception to "the body is never read" in ADR 0023.

## Consequences

- Built from the documentation, which contradicts itself. Its page on transactions says `reimbursed` credits the
  seller; its page on orders says the money went back to the payer. We follow the first. `docs/deploy.md` says how
  to check it with a real case.
- A second dispute of the same order, after one the seller won, has the same notice id and changes nothing.
- If a chargeback is the first notice of a purchase, its credits were never added. If the seller then wins, the
  log says so and the owner solves it by hand.
