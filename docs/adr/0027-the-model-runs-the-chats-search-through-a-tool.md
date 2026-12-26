# 0027. The model runs the chat's search through a tool

- **Status:** accepted; amends [ADR 0025](0025-ag-ui-for-the-chat.md)
- **Date:** 2026-12-26
- **Deciders:** Andrés asked for the tool call; the developer agent, unattended, chose the details

## Context

The chat asked the model for a JSON answer and the server always searched next. Andrés wants the search to be a
tool that the model calls. The search can charge a credit, so a wrong or repeated call must not cost anything.

Both providers' documentation was checked on 2026-12-26:

- **Gemini** (`generateContent`): `mode: "ANY"` makes the model answer with a function call, limited to
  `allowedFunctionNames`. It can still return several calls.
- **Claude**: the newer models refuse a request that forces a tool call, with a 400. Haiku accepts it.
  `disable_parallel_tool_use` limits the answer to one call.

## Options

1. **Two tools, one request**: the model calls `search_homes` or `ask_renter`, and the server does the rest.
   Pros: same cost and wait as before; asking is an explicit choice. Cons: the model never sees the result.
2. **A second request with the result**: the usual tool loop. Cons: twice the cost and wait, for a text that
   [ADR 0008](0008-explanations-worded-by-code.md) doesn't let the model write.
3. **One tool with a `question` field**: Cons: one call would both search and ask.
4. **Gemini's `VALIDATED` mode**: Cons: lets the model answer in text, which the chat can't use.
5. **A provider SDK or a multi-provider library**: Cons: a new dependency over one more request format.

## Decision

Option 1.

- **Tools:** `search_homes` takes the needs, or only the change when the renter already has a search.
  `ask_renter` takes one question. After an answered question only `search_homes` is offered.
- **Which call counts:** the first one. The rest are ignored, so a message searches and charges at most once. An
  unknown tool, arguments that Zod refuses, a call written as text or no call at all is a failed reading: no homes
  and no charge.
- **Forcing the call:** `ANY` for Gemini, `any` for Claude Haiku. Other Claude models get `auto` and an
  instruction to always call one tool. If one answers in text, the reading fails.
- **What the model can't set:** the account, the price and the permission to pay. They come from the session and
  the page. Any other argument is dropped.
- **Events:** the search is told as `TOOL_CALL_START`, `TOOL_CALL_ARGS`, `TOOL_CALL_END` and
  `TOOL_CALL_RESULT`. The arguments are the checked needs that the server searches with, not the model's text. The
  result says only how the search ended, such as `{"status":"shortlist"}`; the homes stay in the state snapshot.
  A question, a missing need or reopening a list has no tool call.
- **Contract:** stays at 3. The page skips the four events, so one opened before the deployment keeps working.

Still in force: code validates and ranks ([ADR 0005](0005-ai-provider-and-models.md),
[ADR 0008](0008-explanations-worded-by-code.md)), spending rules ([ADR 0011](0011-spending-credits.md)), the free
ranking without an account ([ADR 0020](0020-signed-out-ranking.md)) and Gemini as an option
([ADR 0022](0022-gemini-as-an-optional-provider.md)).

## Consequences

- Another AG-UI client can show the search as a tool call.
- Two request formats per provider to keep working: answers with a schema and tool calls.
- The saved evaluation answers replay as tool calls, so `pnpm eval` checks the code, not the models. Run
  `pnpm eval:live` before changing the reading model or the tools' descriptions.
- Add a tool only when the model has a new decision to make.
