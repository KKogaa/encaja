# encaja

Web app that ranks Lima rental listings against a renter's needs and explains each match. Interface in
Spanish (Peru); code, docs, commits and issues in English.

## Commands

| Task                              | Command                                        |
| --------------------------------- | ---------------------------------------------- |
| Install                           | `pnpm install`                                 |
| Apply migrations                  | `pnpm db:deploy`                               |
| Create a migration                | `pnpm db:migrate --name <name>`                |
| Run locally                       | `pnpm dev`                                     |
| Format / lint / types             | `pnpm format` / `pnpm lint` / `pnpm typecheck` |
| Unit tests, no database           | `pnpm test`                                    |
| Credits under concurrent writes   | `pnpm test:money`                              |
| One test file                     | `pnpm vitest run <path>`                       |
| Match quality (`db:deploy` first) | `pnpm eval`; paid: `pnpm eval:live`            |
| Import a shared CSV               | `pnpm sources` (docs/shared-listings.md)       |
| Refund a purchase                 | `pnpm refunds` (docs/deploy.md)                |
| Check for new matches             | `pnpm alerts` (docs/deploy.md)                 |
| Rebuild the places file           | `pnpm places <file>` (docs/places.md)          |
| Build, then check the built app   | `pnpm build && pnpm smoke`                     |
| Screenshot a screen (by hand)     | `pnpm shots <path>...`                         |

First run: `pnpm install && pnpm db:deploy`. No `.env`, account or server is needed.

Each checkout and worktree has its own database, the git-ignored file `data/encaja.db`. `TURSO_DATABASE_URL`
names another one. To start again, delete the file with its `-wal` and `-shm` files and run `pnpm db:deploy`.

`pnpm smoke` uses port 3199; `SMOKE_PORT=<port> pnpm smoke` changes it.

`pnpm shots` reads the app at `SHOTS_URL` (`http://localhost:3000`) and saves to `SHOTS_DIR` (the temp folder).
It takes each route in light and dark (file suffix `-dark`); `SHOTS_FULL=1` captures the whole page.
`CHROME` names the browser, `SHOTS_TIMEOUT_MS` limits how long it may run and `SHOTS_CLEANUP_RETRIES`
(5) how often it retries removing its browser profile.

CI (`.github/workflows/ci.yml`, job `ci`) runs a secret scan and then the checks above, except
`pnpm eval`. It uses no
repository secrets; keep it that way.

## Structure

```text
src/app/                 routes and pages; thin, they call modules
src/modules/<feature>/   schema.ts (Zod), data.ts (database), UI, tests
src/server/              server-only shared code: db.ts, auth/, ai/, payments/
src/components/, src/lib/ shared UI and helpers
src/proxy.ts             Clerk wiring
prisma/                  schema and migrations
docs/adr/                technical decisions; docs/deploy.md is the deploy guide
docs/design.md           what each screen is for; read it before changing the interface
docs/design-system.md    how it looks: tokens, components, states; read it too
```

`src/modules/districts` is the example to copy: table → `data.ts` → route → hook, with tests at each
level.

## Rules

- **Public repo.** Never commit secrets, real listings, user data, tuned prompts, partner files, pricing
  margins or legal notes. Fixtures are invented.
- **No scraping.** Never crawl portals, fetch a pasted link or evade bot detection. Listings enter through
  a source adapter that records the permission status (ADR 0001).
- **AI reads and explains; code decides.** Ranking, monthly cost, must-haves and the explanation's sentences
  are pure functions (ADR 0008). A field that the text doesn't state is unknown, never guessed (ADR 0005).
- **Photos** of shared homes and new projects reach the browser only through `/fotos/`, never as the site's address, and are never
  stored, logged or sent to an AI (ADR 0028). Copies live in extracto's R2 bucket; encaja only reads them (ADR 0039, ADR 0040).
- **Strip phone numbers and emails** before any AI call. Never log listing text, prompts or AI answers.
- **Private data:** call `requireUser()` from `@/server/auth` in every private route and action, and filter
  by its id. Tables with user data have an indexed `ownerId`. Someone else's record returns 404. The proxy
  alone protects nothing. `/api/mcp` takes the owner from the assistant's Clerk OAuth token or copied key instead (ADR 0014, ADR 0031).
- Only `src/server/auth`, `src/proxy.ts` and `src/app/layout.tsx` import Clerk.
- Get the database client with `getDb()` inside a function. The build runs without a database.
- Every change to credits, purchases or refunds runs in `inWriteTransaction()` (ADR 0018). It can run its
  callback more than once: use only its `db` inside, and no AI, payment or other network call.
- Validate requests, AI output and external responses with Zod.
- Migrations must work with the version already running: add first, remove in a later release. Never edit
  an applied migration.
- Keep the source link in the footer: AGPL requires it.
- A new environment variable goes in `.env.example` and `docs/deploy.md`.
- Dependencies are pinned. A story doesn't upgrade them; TypeScript 6, ESLint 9 and Prisma 7 are held back
  on purpose (ADR 0001).
- A decision that changes an ADR needs a new ADR.

## Tests

- Unit tests only (ADR 0017): `*.test.ts(x)` run in jsdom without a database. Don't write integration tests.
  The one exception is `pnpm test:money` (ADR 0018).
  Fake the database (`tests/fake-db.ts`), terminal and network.
- Test behaviour through the module's public function, route or rendered text.
- No test calls a paid or external service.

## Services

| Service                  | Use                                                     | Decision                                         |
| ------------------------ | ------------------------------------------------------- | ------------------------------------------------ |
| Vercel, Turso            | Hosting (`iad1`), libSQL database                       | ADR 0004, ADR 0018                               |
| Clerk                    | Sign-in; optional locally                               | ADR 0003                                         |
| Claude API               | Reads needs and listings; picks each home's main reason | ADR 0005, ADR 0008, evaluation in ADR 0006, 0017 |
| Gemini API (optional)    | The same two jobs, when the model variable names it     | ADR 0022                                         |
| Mercado Pago (optional)  | Payment of credit packs; off by default                 | ADR 0023                                         |
| Banco Central (BCRP) API | Soles/dollar rate, series `PD04640PD`                   | ADR 0001                                         |

## Git

Branch from `master`, open a pull request, squash merge. Titles and commits follow Conventional Commits.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
