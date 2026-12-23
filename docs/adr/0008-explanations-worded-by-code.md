# 0008. Code words the explanation, Claude picks what matters

- **Status:** accepted
- **Date:** 2026-12-23
- **Deciders:** the developer agent, unattended; Andrés confirms or reverts it

## Context

[ADR 0005](0005-ai-provider-and-models.md) has Claude explain each match in plain Spanish. Every claim must
trace to a stored fact, and an invented attribute is the worst failure. Code can check which need a sentence
is about and its numbers, but not its other words: "Tiene 2 dormitorios y mucha luz" would pass.

## Options

1. **Claude writes sentences, code checks them**: Pros: varied wording. Cons: an invented detail can pass the
   check, and a failure leaves no explanation.
2. **Code writes one sentence per need from stored facts, Claude orders them**: Pros: nothing can be
   invented, and a failure still leaves a full explanation. Cons: fixed wording, and Claude does less.
3. **Code only, no model**: Pros: free and instant. Cons: the main reason follows a fixed order and ignores
   what sets a home apart.

## Decision

Option 2. Claude gets the sentences, without the listing or its link, and returns the needs in order of
importance for each home. Code drops a need that has no sentence, and adds back any that Claude leaves out.
This changes only the explaining part of ADR 0005.

## Consequences

- Without a key, or when the call fails, the sentences keep the order of the needs form.
- Listings state four of the eight needs today, so Claude's choice is small. Compare it with option 3 in the
  evaluation (#15) before paying for it at volume.
- A new need or fact needs its sentence in `src/modules/shortlist/explain-match.ts`.
