# 0001. One TypeScript app on Next.js, organised in modules

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** Andrés

## Context

encaja turns a renter's needs into a ranked, explained list of rental listings in three Lima
districts. The first version is a web app with forms, a few AI calls and a small team, so one
language and one deployment matter more than independent scaling. Ranking, monthly cost and must-have
checks have to give the same answer every time. The repo is public and AGPL-3.0. [Product brief and backlog](https://github.com/users/KKogaa/projects/10) (private board).

Listings are pasted by the user. The separate extracto project may supply listings later.

## Options

1. **One TypeScript app (Next.js App Router)**: pages, API and logic in one repo and deployment.
   Pros: one language, shared types, least to run. Cons: tied to Next.js conventions.
2. **Python API (FastAPI) + React frontend**: Pros: strong data tooling. Cons: two languages, two
   deployments, a contract to keep in sync, and nothing in the first version needs Python.
3. **SvelteKit**: Pros: less code per page. Cons: smaller ecosystem for auth and components.

## Decision

Option 1: Next.js 16 with the App Router, TypeScript, pnpm, Zod and Tailwind CSS.

- One modular monolith. Each feature lives in `src/modules/<feature>` and owns its schema, data access
  and UI.
- Ranking, monthly cost and must-have checks are pure functions with no AI, network or database.
- Listings enter through a source adapter that records the source and its permission status. Pasted
  text is the first source; extracto can become another one without touching ranking.
- encaja never crawls portals, fetches pasted links or evades bot detection.
- Zod schemas validate every boundary: requests, AI output and external APIs.

## Consequences

- A story usually touches one module, and the same types reach the page and the API.
- Long jobs don't fit in a request. Revisit if a task needs more than a few minutes.
- The soles/dollar rate comes from the Banco Central de Reserva del Perú free API, daily series
  [`PD04640PD`](https://estadisticas.bcrp.gob.pe/estadisticas/series/api/PD04640PD/json), without a key.
  It returns `n.d.` for days without a published rate, so store the latest published rate with its date.
- AGPL requires offering the source to people who use the site: the footer links to the deployed commit.
- TypeScript stays on 6 and ESLint on 9 until `eslint-config-next` supports newer majors; Prisma stays
  on 7 until 8 is stable.
