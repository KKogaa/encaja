# Deploy

GitHub Actions checks the code. Vercel builds and deploys it: merging to `master` deploys to production, and no
branch gets a [preview](#previews). Migrations run inside the Vercel build
(`vercel-build` in `package.json`).

**Not tested yet:** no one has run encaja on a hosted Turso database or deployed this version to Vercel. The
checks run on a local libSQL file.

CI needs no secrets. Never paste a key into an issue, a pull request, a chat or a file in this repo.

## Previews

No branch or pull request gets a preview: Vercel limits how many deployments a day can be made, and production
shares that limit. `vercel.json` turns automatic deployments off for every branch except `master`.

When you need a one-off test deployment, push your branch and run this by hand. It counts toward the daily limit
(100 on Hobby), and it uses the Preview variables and the preview database:

```bash
git clone --branch <branch> https://github.com/KKogaa/encaja.git <folder>
cd <folder>
vercel link
vercel deploy
```

Always deploy from a fresh clone: `vercel deploy` uploads the folder, including files that git ignores, such as
`.env`, `data/` and `private/`.

A test deployment's build runs your branch's migrations on the shared preview database. Without one, they first
run in production on merge, so check them locally with `pnpm db:deploy` before you merge.

## First setup

The account owner does this once, in this order.

### 1. Vercel project

1. In Vercel, choose **Add New → Project** and import `KKogaa/encaja`. Keep the detected Next.js settings
   and leave the build command empty so Vercel uses `vercel-build`.
2. Deploy. **The first deployment fails** because there is no database yet.
3. In the project settings check: Node.js **26.x**, function region **Washington, D.C. (iad1)**,
   production branch **master**, and that system environment variables are exposed: the build needs
   `VERCEL_ENV`.
4. Keep **Deployment Protection** and **Git Fork Protection** on, so test deployments stay private and a fork
   can't read the variables without approval.
5. Nothing to set: `vercel.json` lets `/api/chat` stop, and not charge, when the person closes the page.

### 2. Turso databases

Two libSQL databases: `encaja` for production and `encaja-preview`, with invented data only, shared by every
preview ([ADR 0018](adr/0018-turso-database.md)). You need the [Turso CLI](https://docs.turso.tech/cli).

1. Run `turso auth login`, then `turso group list`. If there is no group, run
   `turso group create default --location aws-us-east-1`. The free plan allows one group. If yours is in
   another region, every write is slower: accept that or pay for a second group.
2. Create both databases, without `--tursodb`: that engine wasn't tested with our money rules.

   ```bash
   turso db create encaja --group <group>
   turso db create encaja-preview --group <group>
   ```

3. For each one, get the address with `turso db show <name> --url` and a token with
   `turso db tokens create <name>`. Never use a group token: it opens both databases.
4. In Vercel, add these two variables twice: with `encaja`'s values for **Production** only, and with
   `encaja-preview`'s for **Preview** only. Paste them straight into Vercel.

   | Variable             | Value                                     |
   | -------------------- | ----------------------------------------- |
   | `TURSO_DATABASE_URL` | The database's address, `libsql://…`      |
   | `TURSO_AUTH_TOKEN`   | That database's token. Mark it sensitive. |

5. Make a [test deployment](#previews) first. Its build log should say `Applied:` and the migration's name. Sign in
   there and spend a starting credit.
6. Deploy production. The home page should list the covered districts.

The build and the app stop, and never use a file, when the address is missing, isn't `libsql://` or belongs to
the other environment: a preview needs a host that starts with `encaja-preview-`, and production refuses one.

Migrations of every test deployment reach the shared preview database. If one that is never merged breaks
it, delete `encaja-preview` and create it again.

Writes to the credit and purchase tables run one at a time. Optional: `DATABASE_TRANSACTION_TIMEOUT_MS`
(10000) limits how long each one waits to start, and then how long it may run. A value of 5000 or less is
ignored: a write can wait 5 seconds for another process.

### 3. Clerk

Without these keys, private features deny access and public pages work.

1. Create the application and set it up as in [on your own machine](#clerk-on-your-own-machine), steps
   1 to 4.
2. In Vercel, add `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` for Production and Preview.
   Add both before redeploying: with only one, the build fails on purpose.
3. Redeploy.

Never delete a user by hand in the Clerk dashboard: only `/cuenta` removes their rows too. Deleted in
Clerk alone, the rows stay behind and an assistant key of theirs keeps working.

For AI assistants signing in with OAuth ([ADR 0031](adr/0031-assistants-sign-in-with-clerk.md)):

1. Start with the development instance and a public test address for `/api/mcp`.
2. Run `clerk agents mcp configure https://<test-address>/api/mcp --instance dev`, then `clerk agents mcp check`
   with the same address. Repeat for production when ready.
3. In Clerk's OAuth settings, turn **Include Audience** and **client ID metadata documents (CIMD)** on, allow
   only Claude's and ChatGPT's clients, leave dynamic client registration off, and keep default scopes as small
   as possible (`openid`). Leave the refresh token grace period as it is.
4. Set `ASSISTANT_URL` in Vercel to the exact public URL of `/api/mcp` (for example `https://example.pe/api/mcp`).

A verified account receives `CREDITS_STARTING` credits once (optional, 3). Changing it doesn't affect
accounts that already received theirs.

#### Clerk on your own machine

Not needed to run the app: without keys `pnpm dev` works with no accounts. Use a **development** instance
only, never production keys.

1. In [Clerk](https://dashboard.clerk.com), create an application named `encaja`. A new application comes
   with a development instance.
2. Under **User & authentication**, turn on email with **Email verification code**. Test emails need the
   code; Clerk sends them no links. Password sign-in may stay on too.
3. Under **SSO connections**, add **Google** for sign-up and sign-in. Development uses Clerk's shared Google
   credentials.
4. Under **User & authentication > User model**, turn **Allow users to delete their accounts** off.
   Accounts are deleted on `/cuenta`, which removes our rows too.
5. Copy both keys from **API keys** into `.env`, as `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and
   `CLERK_SECRET_KEY`. Set both or neither: with only one, the app fails on purpose. With both set,
   `AUTH_DEV_USER_ID` is ignored.
6. Restart `pnpm dev`, press **Ingresar** and sign up with a
   [test email](https://clerk.com/docs/guides/development/testing/test-emails-and-phones), such as
   `name+clerk_test@example.com`, and the code `424242`. No email is sent. If the application requires a
   password, the window also asks for one.

Each checkout reads its own `.env`, so create one in a worktree too. Leave the two `TURSO_` variables out of it:
without them the app uses the checkout's own file. Keys never go in an issue, a pull request, a chat or the
repo.

### 4. Anthropic

Reads needs that renters write in their own words, and the text of listings they paste. Without a key,
both pages say they can't read the text; the start page also offers the form. It also picks the main reason
for each home in the shortlist, once per visit; without a key the reasons keep a fixed order.

Create an account in the [Claude Console](https://platform.claude.com) and set a monthly spend limit
**before** creating a key. Anyone can send text without signing in, so add a rate limit (for example a
Vercel Firewall rule on `POST /`, `POST /api/chat`, `POST /necesidades`, `POST /avisos` and `POST /opciones`) too.
The chat route also counts messages in the database (`rate_limit_counts`, keyed by an HMAC of the caller's address;
no raw IP is stored or logged). Optional variables, with their defaults: `CHAT_LIMIT_PER_MINUTE` (6 per visitor),
`CHAT_LIMIT_PER_DAY` (60 per visitor) and `CHAT_LIMIT_ALL_PER_DAY` (1000 for everyone).
Then add the key to Vercel as `ANTHROPIC_API_KEY`,
marked sensitive. Optional variables, with their defaults: `AI_READ_MODEL` (`claude-haiku-5-5`), `AI_READ_TIMEOUT_MS`
(15000), `AI_READ_MAX_RETRIES` (1), `AI_READ_MAX_TOKENS` (4096), `AI_READ_MAX_TEXT_LENGTH` (600
characters of needs) and `AI_READ_MAX_LISTING_LENGTH` (6000 characters of a listing). `ADJUST_STEP_SHARE`
(0.1) is how far "más" or "menos" without a number moves the budget or area. For the shortlist:
`AI_EXPLAIN_MODEL` (`claude-sonnet-5-6`), `AI_EXPLAIN_EFFORT` (`low`, `medium` or `high`; `low`),
`AI_EXPLAIN_TIMEOUT_MS` (10000), `AI_EXPLAIN_MAX_RETRIES` (0) and `AI_EXPLAIN_MAX_TOKENS` (4096, thinking
included).

#### Gemini (optional)

Claude is the default. A job goes to Gemini when its model variable names a Gemini model:
`AI_READ_MODEL` or `AI_EXPLAIN_MODEL` set to `gemini-3.5-flash-lite` or `gemini-2.5-flash-lite`
([ADR 0022](adr/0022-gemini-as-an-optional-provider.md)). Google limits the 2.5 models to accounts that
have used them before, so a new key needs 3.5. Each job can use a different provider.

Create a key in [Google AI Studio](https://aistudio.google.com) and set it as `GEMINI_API_KEY`, marked
sensitive on Vercel. Without it, a job on Gemini behaves as a job on Claude does without its key. The other
`AI_` variables apply to both providers. `AI_EXPLAIN_EFFORT` sets how much the model thinks.

**Use the free tier for invented data only.** There, Google may use what you send and what it answers to
improve its products, and people may review it. Real users need a key from a project with active billing.
Set a spend limit first. See the [terms](https://ai.google.dev/gemini-api/terms).

#### Evaluation

To measure match quality on the fixed test set with the real models, which costs money, run
`pnpm db:deploy`, then `pnpm eval:live` with the chosen models' keys in the shell: `ANTHROPIC_API_KEY`,
`GEMINI_API_KEY` or both. To try Gemini, set `AI_READ_MODEL` and `AI_EXPLAIN_MODEL` there too. It records the answers in
`src/modules/evaluation/saved-answers.json` (commit them so `pnpm eval` replays them) and writes the
explanations to `private/evaluation-report.md` for a person to read. `EVAL_MODE` is set by the
`eval:live` script; don't set it elsewhere.

### 5. Exchange rate

The soles/dollar rate comes from the Banco Central (BCRP) and needs no account or key. Optional variables,
with their defaults: `BCRP_RATE_URL` (series `PD04640PD`), `BCRP_TIMEOUT_MS` (5000) and
`BCRP_REVALIDATE_SECONDS` (3600).

#### Mortgage rate (optional)

Without these, a home for sale shows no monthly mortgage estimate (ADR 0037). Copy the average mortgage rates that
the SBS publishes, as effective annual percentages (`9.00`), and their date:

- `NEXT_PUBLIC_MORTGAGE_RATE_PEN`: the rate for prices in soles.
- `NEXT_PUBLIC_MORTGAGE_RATE_USD`: the rate for prices in dollars.
- `NEXT_PUBLIC_MORTGAGE_RATE_DATE`: the date of both, as `YYYY-MM-DD`.
- `NEXT_PUBLIC_MORTGAGE_RATE_MAX_AGE_DAYS` (45): how many days after that date the rates are still used.

They are public and set at build time, so redeploy after changing them. The estimate disappears once the date is older than that limit.

### 6. AI assistants

Off by default. Keep it off until `pnpm eval` shows no broken must-have. `ASSISTANT_ACCESS=on` opens `/api/mcp`,
`/.well-known/oauth-protected-resource/api/mcp`, the install page `/conectar` with its button in the desktop top bar,
and the assistant section on `/cuenta`
([ADR 0014](adr/0014-assistant-access.md), [ADR 0031](adr/0031-assistants-sign-in-with-clerk.md)). It also
requires Clerk keys and `ASSISTANT_URL` (the exact public URL of `/api/mcp`, using `https://` or `http://` on
localhost, with no query or hash). Any other value closes all of them at once.
Redeploy after changing it. Add a rate limit too, for example a Vercel Firewall rule on `POST /api/mcp`.
A connected assistant can spend 1 credit a day unless the renter changes it on `/cuenta`
([ADR 0015](adr/0015-assistant-spending.md)). Each credit covers 10 assistant lists; they stay separate from
the site's lists and included changes ([ADR 0033](adr/0033-price-of-assistant-lists.md)).

Old copied keys (`encaja_...`) are no longer accepted; their table (`assistant_tokens`) remains until a later release
drops it so deployments stay compatible with the running version.

To try it on your machine, configure Clerk keys, `ASSISTANT_URL=http://localhost:3000/api/mcp`, and
`ASSISTANT_ACCESS=on` in `.env`, then run `pnpm dev`.

### 7. Alerts for new matches

Off by default. Keep them off until `pnpm eval` shows no broken must-have. `MATCH_ALERTS=on` opens `/alertas`
([ADR 0016](adr/0016-match-alerts.md)). Any other value closes it and stops the check. Redeploy after changing
it.

Nothing runs the check on its own. After importing listings, run it with `MATCH_ALERTS=on` and the
`TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` and Clerk keys of that environment:

```bash
pnpm alerts
```

It prints how many accounts were checked and what happened, without names or listings. It is safe to run again:
nobody pays twice for the same home. It ends with an error if one account failed; the others are done.

To try it on your machine, set `MATCH_ALERTS=on` in `.env`, turn alerts on at `/alertas`, import an invented CSV
from a source with paid use ([shared listings](shared-listings.md)) and run `pnpm alerts`.

### 8. Extracto's homes

The app reads them from extracto's database ([ADR 0019](adr/0019-reading-extracto-homes.md)) and ranks them with the
other shared homes ([ADR 0021](adr/0021-ranking-extracto-homes.md)). They show once the `extracto` permission is
recorded ([shared listings](shared-listings.md#extractos-homes)). Leave its paid and assistant use off unless every
site's owner allows it. extracto must have its `encaja_homes_v1` and `encaja_rooms_v1` views in place.

1. Get the address of extracto's database with `turso db show <name> --url` and a **read-only** token for that
   database with `turso db tokens create <name> --read-only`. The token can read the whole database. Never use a
   group token.
2. In Vercel, add both for **Production** only. Previews and local runs leave them empty.

   | Variable                  | Value                                       |
   | ------------------------- | ------------------------------------------- |
   | `EXTRACTO_DATABASE_URL`   | extracto's database address, `libsql://…`   |
   | `EXTRACTO_DATABASE_TOKEN` | The read-only token. Mark it **sensitive**. |

3. Redeploy.

New building projects ([ADR 0038](adr/0038-reading-extracto-projects.md)) need their own permission record,
`extracto-projects`, which ships off, and extracto's `encaja_projects_v1` view. They use the same connection. Their
photos also need `pnpm sources photos extracto-projects on`, their sites in `EXTRACTO_PHOTO_HOSTS` and extracto's
`encaja_project_photos_v1` view ([ADR 0040](adr/0040-project-photos.md)).

Optional: `EXTRACTO_TIMEOUT_MS` (5000) limits how long one read waits.

`EXTRACTO_PHOTO_HOSTS` names the sites whose photos `/fotos/` may serve
([ADR 0028](adr/0028-photos-through-encaja.md)): exact host names separated by commas, such as
`fotos.example.com,img.example.org`, without `https://`, wildcards, ports, paths or IP addresses. Leave it empty until
the open points of that ADR are settled. Empty, or with one wrong entry, no photo is served and nothing is fetched; a
wrong entry also logs `EXTRACTO_PHOTO_HOSTS is not valid`. Photos also need the
[permission](shared-listings.md#extractos-homes) and extracto's `encaja_home_photos_v1` view.

When a site's owner asks to be named, add the name after its host, as in
`fotos.example.com=Portal Ejemplo,img.example.org` ([ADR 0030](adr/0030-name-a-photo-site.md)). Its homes then say
"Fotos: Portal Ejemplo" with their photos. A name has at most 60 characters and no comma or `=`.

With neither `EXTRACTO_DATABASE_URL` nor `EXTRACTO_DATABASE_TOKEN` nothing is read. With only one, reading fails and
names the missing one. When the database doesn't answer in time, refuses the token or has no view, the log says
`Extracto homes unavailable` with the kind of failure. If the permission allows paid use, no list is sold until
it answers again, and `pnpm alerts` sends nothing and exits with 1: run it again later. The same happens to every
alert, rental ones included, when the sales view (`encaja_sales_v1`) can't be read and `extracto-sales` allows paid use.

extracto can join the adverts of one home, so a home's code can change. `encaja_home_codes_v1` says which code each old one
has now ([ADR 0041](adr/0041-home-codes-can-change.md)). Without that view, encaja takes it that no code has changed. If it
exists and can't be read, the log says `Extracto home codes unavailable`, `pnpm alerts` sends nothing and exits with 1, and
comparisons with extracto's homes are not sold. Run one `pnpm alerts` at a time: two at once, while a home is being joined,
could send it twice.

#### Photo copies in Cloudflare R2

extracto keeps copies of the photos it may copy in a private R2 bucket, and `/fotos/` sends those instead of asking the
listing's site ([ADR 0039](adr/0039-photo-copies-in-r2.md)). Photos without a copy work as before.

1. In Cloudflare, create an R2 key with **Object Read only**, for that bucket only.
2. In Vercel, add the four settings for **Production** only, all **sensitive**. Previews and local runs leave them empty.

   | Variable                            | Value                                                                           |
   | ----------------------------------- | ------------------------------------------------------------------------------- |
   | `EXTRACTO_COPIES_ENDPOINT`          | The account's S3 address, `https://…`, without the bucket or a slash at the end |
   | `EXTRACTO_COPIES_BUCKET`            | The bucket's name                                                               |
   | `EXTRACTO_COPIES_ACCESS_KEY_ID`     | The key's id                                                                    |
   | `EXTRACTO_COPIES_SECRET_ACCESS_KEY` | The key's secret                                                                |

3. Redeploy.

All four are needed. If one is missing or wrong, photos come from the listings' sites, and when a photo has a copy the
log says `Photo copies are off, not valid:` with the names of the settings, never their values. `Extracto photo not shown:
copy …` means that R2 didn't give a usable file: `status 403` is a wrong key, `status 404` a missing file.

To stop using copies, remove the four settings and redeploy. To stop showing photos at all, turn them off in the
[permission](shared-listings.md#extractos-homes).

## Check a deployment

```bash
pnpm smoke https://<production-domain>
```

## Roll back

In Vercel, open the last good production deployment and choose **Instant Rollback**. This restores the
code, not the database, so every migration has to work with the previous version of the code.

## Before real users

- A domain, connected to Vercel.
- A Clerk production instance on that domain, with our own Google OAuth credentials and **Allow users to
  delete their accounts** off.
- Only invented data in `encaja-preview`: every test deployment reads it.

## Before selling or promoting

- Vercel Pro: the Hobby plan is for non-commercial use.
- The match-quality targets pass: `pnpm eval` shows no broken must-have. Until then, keep sales off.
- Mercado Pago set up and tried with test cards, as below ([ADR 0023](adr/0023-mercado-pago.md)).
- A boleta or factura for each sale: the receipt in the app is not one.
- The final terms (refunds, expiry) and the official complaints sheet. Both pages are drafts today.

Sales are off by default. They need the variables below; if a required one is missing, nothing can be
bought. Redeploy after changing them.

| Variable                     | Value                                                                        |
| ---------------------------- | ---------------------------------------------------------------------------- |
| `PAYMENT_PROVIDER`           | `mercadopago`. `fake` is for development and tests; production ignores it.   |
| `MERCADOPAGO_ACCESS_TOKEN`   | The application's access token. Mark it sensitive.                           |
| `MERCADOPAGO_WEBHOOK_SECRET` | The secret signature of its webhooks. Mark it sensitive.                     |
| `MERCADOPAGO_TIMEOUT_MS`     | Optional. How long to wait for an answer, 1000 to 15000. Default 8000.       |
| `MERCADOPAGO_RETRY_DELAY_MS` | Optional. The pause before creating an order again, 0 to 5000. Default 2000. |
| `PAYMENT_NOTICE_SECRET`      | Only with `fake`: signs its notices, 16 characters or more.                  |
| `CREDITS_PACKS`              | The packs, as below. Remove it to stop sales.                                |
| `SELLER_NAME`                | Legal name of the seller.                                                    |
| `SELLER_RUC`                 | Its RUC, 11 digits.                                                          |
| `SELLER_ADDRESS`             | Its address.                                                                 |
| `SELLER_EMAIL`               | Where complaints arrive.                                                     |

`CREDITS_PACKS` lists 1 to 4 packs as `credits:céntimos`, separated by commas and without spaces, such as
`10:1500,25:3000` (invented prices). The price is the total, IGV included, and each size appears once. If the
setting is missing or any pack in it is invalid, nothing is on sale. The log says so once the provider and the
four `SELLER_` variables are set.

The four `SELLER_` variables alone show `/terminos` and `/reclamos`, linked in the footer.

To try a purchase on your machine, set `PAYMENT_PROVIDER=fake`, `PAYMENT_NOTICE_SECRET`, `CREDITS_PACKS` and
the `SELLER_` variables to invented values in `.env`, run `pnpm dev` and open `/creditos`. No money moves.

### Set up Mercado Pago

The integration follows Mercado Pago's documentation and has not been tried against its sandbox yet. Do these
steps before selling:

1. Create an application for Checkout Pro with the Orders API.
2. Under Webhooks, set `https://<host>/api/payments/notices` with the events "Order (Mercado Pago)" and
   "Chargebacks" ("Contracargos"). Do it once for Test, with the host of a [test deployment](#previews), and once
   for Production. Each has its own secret signature. Every `vercel deploy` gets a new host: update the Test one.
3. In Vercel, put the test token and secret in **Preview** and the production ones in **Production** only.
   Redeploy, and make a new test deployment.
4. Deployment Protection blocks notices to a test deployment. Create a "Protection Bypass for Automation" secret and
   add it to the Test address as `?x-vercel-protection-bypass=<secret>`. Don't turn protection off.
5. In a private window, buy a pack on the test deployment with Mercado Pago's test cards. The cardholder's name
   decides the result: `APRO` approves, `OTHE` declines and `CONT` stays pending. The credits must arrive once,
   and only for `APRO`. Check that the payment page offers Yape, and a card without a Mercado Pago account:
   `/creditos` says so. The receipt must name the method ("Medio de pago").
6. Check that the test order's number starts with `ORDTST`. **If it doesn't, don't sell:** production tells test
   orders apart by it.
7. Refund that purchase with `pnpm refunds approve`, as below, with the Preview variables. The purchase must
   read "Compra devuelta" and its credits must go once. Approve it again: nothing more is returned. **If the log
   says that the order changed nothing with `processed refunded`, don't sell:** the code expects `refunded`.
8. Remove the bypass secret from Vercel and from the Test address.

To stop sales, remove `CREDITS_PACKS` and keep the token and the secret, so that orders already open can still
add their credits.

If the log says "A payment doesn't match its purchase", the buyer may have paid without receiving credits. Fix
the cause, then send the notice again from Mercado Pago's panel.

### Refund a purchase

A renter gives you the number on their purchase page. Run these with the `TURSO_DATABASE_URL`,
`TURSO_AUTH_TOKEN` and payment variables of the environment where the purchase was made ([ADR 0013](adr/0013-refunding-credits.md)):

```bash
pnpm refunds approve <purchase number>
pnpm refunds list   # in process, failed or returned in part
```

If the command says that the provider's answer is unknown, approve the refund again: the money is returned only
once. If the log keeps saying `idempotency_key_already_used` and the panel shows the order as not refunded, refund
it in the panel: its notice completes the refund here. A failed refund stays in the list. Solve it with the
provider, then approve it again, which sends a new request.

Mercado Pago returns a payment only within 180 days of its approval, and only if your account has enough
available balance. If it refuses, the credits are released and the log shows its error code. An accepted refund
stays "Devolución en curso" until Mercado Pago's notice arrives. If it doesn't, look at the order in its panel
and send the notice again from there.

Otherwise, refund with the command, not in the panel. If you did it in the panel first, approve the refund here too, then send
the order's notice again.

"Devuelta en parte" means that part of the payment was returned in Mercado Pago's panel. The credits don't change.
The case stays in the list until the purchase is refunded in full. With "sin créditos", the purchase never got its
credits and no command adds them: return the rest of the payment in the panel. That case stays in the list.

To try it on your machine, buy a pack, run `NODE_ENV=development pnpm refunds approve <purchase number>` and
open `/pago-de-prueba?compra=<purchase number>` to complete or refuse it.

### Answer a chargeback

A buyer can dispute a payment with their bank. When Mercado Pago tells us, the purchase reads "Pago revertido" and
its credits are removed ([ADR 0026](adr/0026-chargebacks-and-partial-refunds.md)). To answer:

1. Open the chargeback in your Mercado Pago account and look at its reason and the deadline for documents.
2. Upload proof of the sale before the deadline: PNG, JPEG or PDF, 10 files and 10 MB at most. The purchase page and
   the account's credit history show what was bought and used. Send only what the case needs.
3. Wait for the decision, which can take up to 6 months. If you win, the credits come back by themselves. If you
   lose, nothing else changes.

If the log says "A reimbursed purchase never got its credits", no command adds them either: return the payment in
the panel.

Don't refund a purchase that is charged back: the command refuses it, and `pnpm refunds list` leaves its refund
out until you win.

To try both cases on your machine, open `/pago-de-prueba?compra=<purchase number>` for a paid purchase.

With your first case, check the purchase after the decision. Mercado Pago's pages disagree on whether `reimbursed`
means that the seller or the buyer got the money. The code expects the seller.
