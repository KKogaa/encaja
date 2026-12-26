# 0023. Credits are paid in Mercado Pago's checkout

- **Status:** accepted; extends [ADR 0007](0007-payments-boundary.md) and [ADR 0012](0012-buying-credits.md);
  extended by [ADR 0026](0026-chargebacks-and-partial-refunds.md)
- **Date:** 2026-12-26
- **Deciders:** the developer agent, unattended; Andrés confirms or reverts it

## Context

Credits need a real provider that takes Yape and cards in soles (#105). ADR 0007 set the interface and
ADR 0012 the rules: only a verified notice adds credits, once per purchase, and nothing is sold until
everything is configured.

## Options

1. **Checkout Pro with the Orders API**: Pros: Yape and cards on Mercado Pago's page; one order carries the
   price, our purchase number and its state. Cons: newer, with fewer examples.
2. **Checkout Pro with the Preferences API**: Pros: widely used. Cons: older; a preference and its payments
   are separate things to match.
3. **A card form on our site**: Pros: the buyer never leaves. Cons: card data near our code, and Yape is
   extra work.

## Decision

Option 1, as one adapter in `src/server/payments` with `fetch` and Zod.

- **Signature first, then the order.** The signature covers the order's id, not the notice's body. Once it
  is right we read the order from the API and trust only that answer. The body is never read.
- **The payment must match the purchase:** the same order, in soles, for its price and paid in full.
  Otherwise nothing is added or stored, and the log names the notice, the purchase and what was wrong. The
  notice can be sent again once the cause is fixed. The comparison is in `applyNotice()`, so every provider
  goes through it.
- **A notice's id is the order's id plus its state,** since one order sends several notices.
- **When the order can't be read, we answer with an error** and Mercado Pago sends the notice again.
- **One idempotency key per purchase.** Creating an order is tried twice with that key. Another attempt by
  the buyer is another purchase.
- **Test orders add nothing in production.** They are told apart by an id that starts with `ORDTST`. That
  comes from Mercado Pago's examples, not from a stated rule, so the owner checks it before selling.
- **A refund returns the whole order, with one idempotency key per attempt.** Approving a refund in process
  repeats the key, so the money is returned once. After a refusal the next approval is a new attempt, with a
  new key. A refusal counts only once the order was read and isn't refunded. Timeouts, server errors and
  problems with the token or the request limit leave the refund in process.
- **A refund notice that nobody approved isn't stored,** so it can be sent again after the approval.
- **The signature's age isn't checked.** A replayed notice only reads the current state again, which is
  applied once.
- **No cash and no instalments.** Cash stays pending for days, and with a single payment the total paid is
  the price.
- **The buyer's verified email** goes to Mercado Pago, which requires it. We don't store or log it. Without
  one, no purchase starts.

## Consequences

- Built from the documentation. Nobody has tried it against the sandbox yet: `docs/deploy.md` has the steps.
- Chargebacks and partial refunds are in [ADR 0026](0026-chargebacks-and-partial-refunds.md).
