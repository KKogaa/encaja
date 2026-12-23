# 0013. How a purchase is refunded

- **Status:** accepted
- **Date:** 2026-12-23
- **Deciders:** the developer agent, unattended; Andrés confirms or reverts it

## Context

Renters should see their balance history and get refunds (#25). ADR 0007 defines `refund()` and the
`refunded` notice; ADR 0011 the ledger; ADR 0012 the purchase. There is no provider, no admin role and no
refund policy yet.

## Options

1. **Remove the credits on approval and add them back if the refund fails**: Cons: a failed refund changes the
   balance and leaves two entries for something that didn't happen.
2. **Hold the credits on approval and remove them on completion**: Pros: the ledger only records what happened.
   Cons: the balance has to subtract what is held.

## Decision

Option 2.

- **The owner approves** with `pnpm refunds approve <purchase number>`. There is no web admin.
- **Whole purchases only**, and only if the account has that many unspent credits. Returning part of a
  purchase needs a price per credit, which is a policy for the owner to set.
- **While a refund is in process** its credits can't be spent and don't count in the balance shown.
- **Only a verified notice completes it.** The purchase and the account are locked, and the ledger entry has
  the key `refund:<purchase id>`, so repeated, simultaneous or different notices remove credits once.
- **An unknown answer is not a failure.** If the request times out or breaks, the refund stays in process and
  its credits stay held. The owner approves it again to repeat the request.
- **A refund fails** when the provider refuses the request (`RefundRefusedError`) or sends
  `refund_failed`, a status this ADR adds to ADR 0007. The credits are released, the purchase page says so,
  and `pnpm refunds list` shows the case until it completes. The owner can approve it again.
- **Completed after failing:** the money went back, so the credits go too, down to a balance of zero at most.
- **A refund nobody approved** changes nothing and is logged. Refund with the command, not in the provider's
  site.

## Consequences

- `refund()` in a real adapter must return the money once even if it is called again for the same purchase.
  Approving a refund in process repeats the request, in case the first one was lost. The adapter treats
  "already refunded" and "already in process" as accepted, and throws `RefundRefusedError` only for a refusal.
- The refund policy in the terms stays to be written by the owner.
- Deleting an account deletes its refunds. If one was in process, the provider still finishes it.
