# 0005. Claude reads and explains, code ranks

- **Status:** accepted; the explaining part is changed by [ADR 0008](0008-explanations-worded-by-code.md); amended by [ADR 0022](0022-gemini-as-an-optional-provider.md), [ADR 0032](0032-unknown-district-is-not-a-match.md) and [ADR 0043](0043-places-from-open-data.md)
- **Date:** 2026-12-22
- **Deciders:** Andrés

## Context

AI has two jobs: turn Spanish free text (a need or a pasted listing) into fields, and explain a match in
plain Spanish. An invented attribute is the worst failure. Pasted listings carry phone numbers and
emails. The repo is public, but tuned prompts are not. [Product brief and backlog](https://github.com/users/KKogaa/projects/10) (private board).

## Options

Prices are per million tokens, input / output.

1. **Claude Haiku 5.5 reads ($0.10 / $0.50), Claude Sonnet 5.6 explains ($2 / $10)**: Pros: cheap where
   volume is high, stronger where wording matters. Cons: two models to evaluate.
   [Pricing](https://platform.claude.com/docs/en/about-claude/pricing)
2. **Claude Opus 5.6 for both ($4 / $20)**: Pros: one model, strongest. Cons: several times the cost
   without evidence that we need it.
3. **OpenAI gpt-6-luna ($0.10 / $0.50) and gpt-6.2-sol ($2 / $10)**: Pros: same prices as option 1.
   Cons: no advantage found for this use.

## Decision

Option 1, with the official TypeScript SDK on the server.

- Models: `claude-haiku-5-5` to read, `claude-sonnet-5-6` to explain. The model for each task is a
  setting.
- AI never ranks, scores or decides a must-have.
- AI output is validated with Zod. A field the text doesn't state is unknown, never guessed.
- Phone numbers and emails are removed before any call.
- Working base prompts live in the repo. Tuned production prompts come from private Vercel environment
  variables and are never committed or logged.

## Consequences

- Switching models is a setting plus an evaluation run ([ADR 0006](0006-evaluation.md)).
- Anthropic [doesn't train on API data by default](https://privacy.claude.com/en/articles/7996868) and
  [deletes it within 30 days](https://privacy.claude.com/en/articles/7996866). The privacy text must say
  that text is processed in the US.
- Vercel limits all environment variables together to 64 KB. Longer prompts need private storage.
- The Anthropic account needs a monthly spend limit before the first AI story ships.
