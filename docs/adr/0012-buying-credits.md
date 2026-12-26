# 0012. How a credit pack is bought

- **Status:** accepted; extended by [ADR 0023](0023-mercado-pago.md)
- **Date:** 2026-12-23
- **Deciders:** the developer agent, unattended; Andrés confirms or reverts it

## Context

Renters should be able to buy credits (#24). ADR 0007 sets the payments interface and ADR 0011 the ledger.
No provider is chosen, and nothing may be sold yet: the match-quality targets still have known violations.

## Options

1. **Pick a provider now**: Pros: a real checkout. Cons: needs an account, keys and a contract that only the
   owner can sign.
2. **Build against the interface with a fake provider**: Pros: the rules are tested before money moves. Cons:
   the real adapter is still to write.

## Decision

Option 2, with sales off unless everything is configured.

- **Selling needs three things:** a provider, the seller's identity and a pack (size and total price with
  IGV). Without any of them nothing can be bought. Removing the pack stops sales; notices, receipts and legal
  pages keep working.
- **The fake provider** runs only in development and tests. A production build ignores it. Its notices are
  signed, so the same checks run as with a real one.
- **Only a verified notice adds credits.** Coming back from the checkout never does.
- **Once per purchase.** A notice id is stored once, the purchase is locked while a notice is applied, and its
  ledger entry has the key `purchase:<id>`. Repeated, simultaneous or different notices add credits once.
- **Status:** pending becomes paid or failed. Failed can still become paid. Paid stays paid.
- **The buyer pays what they saw.** The form sends the price shown; if it changed, nothing starts. A purchase
  keeps its own price and credits.
- **The receipt** is the purchase page. It says that it is not a boleta or factura.
- **Refunds** (`refund()` and the `refunded` status of ADR 0007) come with #25.
- **Terms and complaints book** appear once the seller's identity is configured. Both are marked as drafts.
  Complaints go by email, so we store no identity documents.

## Consequences

- Before selling, the owner supplies what `docs/deploy.md` lists.
- A real provider is one file in `src/server/payments` and its variables.
- Deleting an account deletes its purchases and credits. A payment confirmed afterwards adds nothing and is
  logged; the owner refunds it in the provider.
