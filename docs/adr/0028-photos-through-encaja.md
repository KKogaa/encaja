# 0028. A home's photos go through encaja

- **Status:** accepted; amends [ADR 0019](0019-reading-extracto-homes.md)
- **Date:** 2026-12-26
- **Amended:** 2026-12-27 (#218): a photo's first bytes decide its type, not the site's header
- **Deciders:** the tech-lead agent, unattended; Andrés confirms or reverts it

## Context

Renters should see photos of extracto's homes (#137, #139). extracto will publish the view
`encaja_home_photos_v1` (`code`, `position`, `url`, `source`; KKogaa/extracto#115). Its `url` is the picture's
address at the listing's site. This ADR decides how the picture gets from there to the phone.

Photos are off in production: the source `extracto` doesn't have `allowPhotos`, and no site's owner has agreed
to it yet (KKogaa/extracto#116).

**Assumptions, not measurements:** 6,000 homes with 10 or 20 photos each, so 60,000 or 120,000 photos; 150 KB
for a stored photo; 60 KB for one sent to a phone; every photo seen once a month. Prices are the official ones
[listed below](#sources), read on 2026-12-26, before tax.

## Options

1. **Link to the site's image.** The browser loads it from the site.
2. **Pass it through encaja.** Our server gets it, makes it smaller and sends it, with a short cache.
   Vercel can do the resizing (2a) or our own function can (2b).
3. **Our own copy.** extracto downloads each photo once and keeps it in Cloudflare R2 (3a) or Vercel Blob (3b).

### Size and cost a month

| Way                   | What we keep               | 60,000 photos                  | 120,000 photos          | Free allowance                                                     |
| --------------------- | -------------------------- | ------------------------------ | ----------------------- | ------------------------------------------------------------------ |
| 1. Link               | Nothing                    | $0                             | $0                      | No limit                                                           |
| 2a. Vercel's resizing | A cache, 3.6 or 7.2 GB     | Pro, $5.58 of usage            | Pro, $11.16 of usage    | 5,000 resizings: covers neither                                    |
| **2b. Our own route** | **A cache, 3.6 or 7.2 GB** | **$0; on Pro, $1.59 of usage** | **Pro, $3.17 of usage** | **About 96,000 resizings; [we stop at 72,000](#vercels-fair-use)** |
| 3a. Own copy in R2    | 9 or 18 GB                 | $0                             | $0.15                   | 10 GB, 1 million writes, 10 million reads                          |
| 3b. Own copy in Blob  | 9 or 18 GB                 | Pro, $1.50 of usage            | Pro, $3.00 of usage     | 1 GB and 2,000 uploads: covers neither                             |

- **Vercel Pro costs $20 a month and includes $20 of usage** (ADR 0004). "Pro" in the table is usage inside that
  amount, so without Pro already, those cells cost $20 a month.
- **2a:** $0.05 per 1,000 resizings and $4 per million cache writes of 8 KB, for one width, and the same transfer
  to phones and requests as 2b.
- **2b:** 0.15 s of processor, and 1 s with 2 GB of memory, per photo. For 60,000: processor $0.32, memory
  $0.35, calls $0.04, transfer from the function $0.22, transfer to phones $0.54, requests $0.12. The free plan
  has 4 processor hours, shared with the rest of the app. Resizing invented 1600x1200 pictures took 11 to
  73 ms of processor on a development machine; Vercel has not been measured.
- **2a and 2b** count a photo again each time its cache ends, in each region and after each deployment. Real cost follows visits, not homes.
- **3a:** $0.0185 per GB from 2027-01-01 ($0.015 today). Sending it to phones through 2b adds that row's cost.
- **3b:** storage $0.023 per GB, uploads $5 per million, transfer $0.05 and $0.06 per GB. It needs Vercel Pro.

### What happens in each case

| Question                         | 1. Link                                   | 2. Through encaja                                            | 3. Own copy                                       |
| -------------------------------- | ----------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------- |
| Visitor's IP address             | The site gets it, with the browser's data | The site sees only our server                                | The site sees only extracto, once                 |
| Permission needed                | To show                                   | To show, and to copy for some hours                          | To copy and to keep                               |
| A link that expires              | Broken photo                              | Works until the cache ends, then the tile                    | Keeps working                                     |
| A site that refuses              | Broken photo                              | The tile; we don't try another way                           | No copy; the owner has to agree or send the files |
| Vercel's plan                    | Not used                                  | Uses the allowances above; see [fair use](#vercels-fair-use) | 3a barely; 3b needs Pro                           |
| Photo gone after permission ends | At the next page load; no address of ours | Within 13 hours; minutes with a purge                        | When extracto deletes the file and its caches end |
| Weight on a phone                | The original, any size                    | At most 60 KB                                                | What we stored                                    |
| Money, account or key            | None                                      | None                                                         | A Cloudflare account and key, or Vercel Pro       |

## Decision

**Option 2b.** It is free to start, needs no account or key, and the site never sees the visitor.

- **Not 1:** it gives the visitor's address to the site, and a photo can weigh anything.
- **Not 2a:** it keeps a photo for the longer of our time and the one the site's server asks for, so a site
  could make it outlive the 24 hours. Also, `/_next/image` answers anyone who has a photo's address without
  checking the permission, and follows redirects without checking the new host.
- **Not 3 yet:** it needs a new account and a permission to keep copies. [It comes next](#when-to-change-to-our-own-copy)
  if 2b doesn't work.

### The address

`GET /fotos/<code>/<id>/<width>`. `id` is the first 16 hexadecimal characters of the SHA-256 of the photo's
`url`. The browser never gets the site's address, and a photo that changes gets a new address. The route accepts
no other address: it isn't a way to load any picture from the internet.

### What code checks, in order

Anything that fails gives an empty 404 and the home's tile. Only a database that doesn't answer gives a 503.

1. The width is allowed, the `id` has the right form and there is no query string. Nothing is read before this.
2. The source `extracto` has a current record with `allowPhotos`, and the allowed hosts are set.
3. The view has a row for that `code` today whose `url` gives that `id`.
4. The `url` is `https`, on the default port, without a login, and its host is **exactly** one of the allowed ones.
5. The site answers 200 within 5 seconds. Redirects are not followed.
6. Its first bytes are those of a JPEG, PNG, WebP or AVIF. The bytes decide, not the `Content-Type`, which
   some image servers get wrong. **Never SVG**, GIF or anything else.
7. It is at most **5 MB**, counted while it arrives, and at most 8,192 pixels on each side and 40 million in all.

The request to the site carries nothing of the visitor: no address, cookie, browser name or page. It says it
is encaja and doesn't pretend to be a browser. A refusal is final: no second try with other headers or by
another route.

This keeps the "no scraping" rule. encaja asks only for a picture that a permitted source published, when
someone is about to see it. It never opens a page or follows a link.

### The allowed hosts

The repo doesn't know the real hosts, and nobody should visit a site to find them.

- They go in `EXTRACTO_PHOTO_HOSTS`: exact host names separated by commas, without wildcards, ports, paths or IP
  addresses. **If it is missing, empty or has one wrong entry, there are no photos.**
- Andrés takes them from what each site's owner confirms in KKogaa/extracto#116, or from pages already saved on
  the Pi. He sets them in Vercel for Production only, never in the repo, an issue or a pull request.
- extracto has its own list of expected hosts. A host has to be in both.
- `images.remotePatterns` in `next.config.ts` stays empty, so `/_next/image` can't load them.

### What the phone gets

| Width | Largest file | For                                                |
| ----- | ------------ | -------------------------------------------------- |
| 320   | 60 KB        | Small photos                                       |
| 640   | 60 KB        | A photo across a phone                             |
| 960   | 150 KB       | Screens at least 768 pixels wide; never to a phone |

Always WebP, one format so there is one cached file per width. Quality is 70, then 50, then 30 until it fits;
if it still doesn't, it is a 404. A photo is never enlarged, cropped or covered. It is turned the right way up and
its hidden data, such as the place where it was taken, is removed.

### How long it is kept

| Answer                                                                                               | Vercel's cache | Browser  |
| ---------------------------------------------------------------------------------------------------- | -------------- | -------- |
| Photo                                                                                                | 12 hours       | 1 hour   |
| Any other 404: not allowed, wrong host, type or size, or the site answered 3xx or 4xx other than 429 | 1 hour         | Not kept |
| 404 because the site was slow, or answered 429 or 5xx                                                | 1 minute       | Not kept |
| encaja's or extracto's database didn't answer (503)                                                  | Not kept       | Not kept |

Use `Vercel-CDN-Cache-Control` for the first column and send `Vercel-Cache-Tag: foto-<code>,fotos` with every
photo, or the purge below finds nothing. Never use `stale-while-revalidate` or `stale-if-error`:
they would serve a photo after its time.

**Removal within 24 hours:**

1. extracto checks its permission records every minute and its view drops the photos. Withdrawn homes and photos
   taken down by the operator leave the view too. Turning off `allowPhotos` in encaja has the same effect at once.
2. New pages no longer have the address, and the route answers 404 when it isn't cached.
3. Cached copies end 12 hours later at most, and a browser's own copy 1 hour after that: **about 13 hours in all**.
4. If it is urgent, delete the cache tag `foto-<code>`, or `fotos` for all, in Vercel's dashboard. That works on
   the free plan. Choose "Delete": "Invalidate" serves the old photo once more.

If the Pi is off, a withdrawal written there doesn't reach the view. Then run `pnpm sources photos extracto off`
against production: homes stay, and the photos are gone within 13 hours, or minutes with a purge. **That command
doesn't exist yet; #139 adds it.** Today a recorded permission can't be changed, only ended for good with all its homes.

Answers also carry `X-Robots-Tag: noindex`, so search engines don't keep copies, `X-Content-Type-Options: nosniff`
and `Cross-Origin-Resource-Policy: same-origin`, so other sites can't show our photos.

### Vercel's fair use

Vercel's rules exclude proxies and hosting media for other sites to link to. We read this as allowed: the
route serves only the photos of homes encaja shows, on encaja's own pages, and resizing pictures from another
host is something Vercel offers. **Vercel hasn't confirmed it**, and it could suspend the whole app. So Andrés asks
Vercel before photos are turned on. Building the route doesn't wait for the answer.

Going over the free allowance can also pause the whole app. Turn photos off, or move to Pro, when they use more
than 3 processor hours (72,000 resizings) or 5 GB of transfer from functions in a month. ADR 0004 already asks for Pro before selling.

### What changes in ADR 0019

- encaja reads a second view, `encaja_home_photos_v1`, with the same token and connection rules. It names its
  columns and asks only for the homes about to be shown, or for the one in the address.
- That read has **1 second**, not 5. If it fails, homes appear with their tiles, in the same order and at the same cost.
- ADR 0019 has no cache. Homes still have none; photos have the times above.

## When to change to our own copy

Ask Andrés for option 3a if, once photos are on, any of these is true:

- in a weekly check by hand of 50 homes with photos, more than 5 show the tile because the site refuses or the link
  expired. The free plan keeps logs for only 1 hour, so they can't count this;
- Vercel says no, or photos go over the limits above.

Our own copy is not a way around a refusal: the owner has to agree to it. encaja doesn't change, because only
what `url` points to does: the copy's host goes in `EXTRACTO_PHOTO_HOSTS`. extracto would need this story:

> **Keep our own copy of each permitted photo.** As a renter, I want a home's photos to keep working when the
> site's links expire, so that I can still see it.
>
> - Given a site whose owner allows keeping copies, when a listing's photos are stored, then each one is
>   downloaded once, with the checks of this ADR, and `url` in the view points to the copy
> - Given a site without that permission, then nothing is downloaded
> - Given a site refuses a download, then it is not tried in another way, and the log counts it without the address
> - Given a permission ends, a home leaves the view or an operator takes a photo down, then the file is deleted
>   within an hour and the bucket's own cache ends within 12
> - Given a file's name, then it can't be guessed from the home or the site
> - Given 9 GB are stored, then the operator gets a warning, because 10 GB are free
> - Depends on: Andrés's yes, a Cloudflare account and a key that only opens that bucket

## Questions for Andrés

None of them stops #139 from being built, because photos stay off. The first two stop turning them on.

1. Will you ask Vercel's support whether this route is fair use?
2. Does each site's owner agree that we copy photos for some hours and show them, and which hosts do they
   come from? (KKogaa/extracto#116)
3. Is 13 hours fast enough for a normal removal, with the purge for urgent ones?
4. Only if we need our own copy: do you accept a Cloudflare account, free up to 10 GB and about $0.15 a month for 18 GB?

## Consequences

- Photos cost nothing to start, and a photo problem never hides a home.
- The first person to see a photo waits for the site and the resizing. The next ones in that region don't.
- If a site's server refuses ours, its homes keep their tiles.
- A photo taken down can still be seen for up to 13 hours unless someone purges it.
- #139 builds the route in `src/modules/extracto-homes`. It also adds `sharp` as a direct dependency, at the version Next.js
  already installs; `EXTRACTO_PHOTO_HOSTS` to `.env.example` and `docs/deploy.md`; and the photo rule to
  `AGENTS.md`. Everything under `/fotos/` goes to this route and is left out of `src/proxy.ts`, because
  the sign-in code would run for every photo and could set a cookie, which stops Vercel from caching.
- #139 also adds `pnpm sources photos <id> on|off`. It changes `allowPhotos` on a current permission and nothing
  else, and `docs/shared-listings.md` explains it. Turning photos on needs it too: `record` refuses an id that exists.
- The log says only the kind of failure, never an address, a host or a home.
- After the first real week, read processor time and transfer in Vercel's usage page, and correct the assumptions here.

## Sources

- Vercel: [fair use](https://vercel.com/docs/limits/fair-use-guidelines),
  [acceptable use](https://vercel.com/legal/acceptable-use-policy),
  [free plan](https://vercel.com/docs/plans/hobby),
  [prices in `iad1`](https://vercel.com/docs/pricing/regional-pricing/iad1),
  [resizing](https://vercel.com/docs/image-optimization) and
  [its prices](https://vercel.com/docs/image-optimization/limits-and-pricing),
  [cache](https://vercel.com/docs/caching/cdn-cache) and [purge](https://vercel.com/docs/caching/cdn-cache/purge),
  [Blob](https://vercel.com/docs/vercel-blob/usage-and-pricing)
- Cloudflare: [R2 prices](https://developers.cloudflare.com/r2/pricing/)
- Next.js: [image settings](https://nextjs.org/docs/app/api-reference/components/image)
