# 0007. A payments interface and our own credit ledger

- **Status:** accepted; extended by [ADR 0023](0023-mercado-pago.md)
- **Date:** 2026-12-22
- **Deciders:** Andrés

## Context

encaja may sell credits later. The first version sells nothing, but the boundary should keep a payment
provider out of the product code. Yape and cards both matter in Peru. [Product brief and backlog](https://github.com/users/KKogaa/projects/10) (private board).

## Options

1. **Small interface + our own credit ledger**: Pros: any provider fits, balances are ours and
   auditable. Cons: we own the ledger rules.
2. **Build directly on Culqi**: Pros: fastest to a first sale; takes Yape and cards at
   [3.44% per online sale, S/ 3.50 minimum](https://culqi.com/tarifas). Cons: provider concepts spread
   through the code.
3. **Build directly on Mercado Pago**: Pros: well known. Cons: same coupling, and we couldn't confirm its
   current rates from an official page.

## Decision

Option 1, documented only. No code until a payments story exists.

```ts
interface PaymentProvider {
  startPurchase(input: {
    purchaseId: string;
    amountInCentimos: number;
    currency: "PEN";
    returnUrl: string;
  }): Promise<{ checkoutUrl: string; providerReference: string }>;

  confirmNotice(request: Request): Promise<{
    noticeId: string;
    purchaseId: string;
    status: "paid" | "failed" | "refunded";
  }>;

  refund(input: {
    purchaseId: string;
    providerReference: string;
  }): Promise<void>;
}
```

- `confirmNotice` verifies that the notice came from the provider and throws otherwise.
- Each `noticeId` is stored under a unique constraint and applied once, in the same transaction as its
  ledger entry.
- The ledger only adds entries. A balance is their sum, and a refund is a new entry.
- Card data never reaches our servers.

## Consequences

- The provider is chosen when there is something to sell.
- Selling also requires Vercel Pro ([ADR 0004](0004-hosting.md)).
