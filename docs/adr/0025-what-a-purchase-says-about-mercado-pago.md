# 0025. What a purchase says about its Mercado Pago payment

- **Status:** accepted; extends [ADR 0012](0012-buying-credits.md) and [ADR 0023](0023-mercado-pago.md)
- **Date:** 2026-12-26
- **Deciders:** the developer agent, unattended; Andrés confirms or reverts it

## Context

The receipt has to say where it was paid and, if Mercado Pago states it, how (#112). An order lasts a day, and
its expiry notice can fail to arrive, which leaves a purchase pending for ever.

## Options

1. **Keep the method and derive the rest when reading**: Pros: one nullable column, no scheduled job. Cons: the
   stored status of a lapsed purchase stays pending.
2. **Ask Mercado Pago when the page is read**: Pros: no column. Cons: a network call on every visit.
3. **A job that closes old purchases**: Pros: the stored status is right. Cons: one more thing to run.

## Decision

Option 1.

- **Only the kind of method is kept:** `yape` or `card`, from the order we read after a verified notice. Never a
  card number or brand. Anything else, or an order with more than one payment, keeps none.
- **Where it was paid** comes from the order's id that the purchase already has.
- **A Mercado Pago purchase still pending after the order's lifetime shows as not completed.** This changes
  what is shown, not what is stored: a late paid notice still adds the credits.

## Consequences

- The migration only adds a column. Purchases paid before it show no method.
- The shape of the method follows Mercado Pago's reference and has not been tried against its sandbox. If it
  differs, the receipt shows no method and the payment still counts.
