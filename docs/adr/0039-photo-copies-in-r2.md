# 0039. Photos come from our own copies in Cloudflare R2

- **Status:** accepted; amends [ADR 0028](0028-photos-through-encaja.md)
- **Date:** 2026-12-27
- **Deciders:** Andrés chose copies on Cloudflare; the developer agent, unattended, settled the details

## Context

The image server of a permitted site answers a home connection and refuses Vercel, so its homes keep their tiles.
ADR 0028 names this as the moment to ask for our own copy (its option 3a), and Andrés chose it (#216).

## Options

1. **Keep asking the site for every photo.** Nothing to store. Homes of a site that refuses Vercel never show photos.
2. **Copies kept on the Pi and opened to Vercel.** No new account. The Pi would have to be reachable from the internet,
   and photos would stop when it is off.
3. **Copies in a private R2 bucket.** Free up to 10 GB. It needs an account and two keys.

## Decision

Option 3. extracto makes, stores and deletes the copies (KKogaa/extracto#149, KKogaa/extracto#151). encaja only reads
them, through `/fotos/`. The address, the headers, the cache times and the checks before the download stay as in ADR 0028.

### The contract with extracto

- `encaja_home_photos_v1` has a last column, `copy_id`: 32 lowercase hexadecimal characters, or NULL. It is random, so
  it can't be guessed from the home or the site. `url` is still the site's address, so photo addresses and site names
  ([ADR 0030](0030-name-a-photo-site.md)) don't change.
- With a `copy_id`, the bucket has `<copy_id>/320.webp`, `640.webp` and `960.webp`, already upright, without hidden
  data and within the weights of ADR 0028. It also has `<copy_id>/full`, which encaja never asks for.
- NULL means that there is no complete copy, or that copying isn't permitted today.

### What encaja does

| Case                                                            | Answer                                        |
| --------------------------------------------------------------- | --------------------------------------------- |
| The photo has a copy                                            | The file as it is stored, without resizing    |
| No copy, no `copy_id` column yet, or a setting missing or wrong | As in ADR 0028: the site is asked             |
| R2 takes over 5 seconds, fails or doesn't have the file         | The tile, kept 1 minute; the site isn't asked |
| The file isn't a WebP, or is over the weight for its width      | The tile, kept 1 hour; the site isn't asked   |

- The photo's host still has to be in `EXTRACTO_PHOTO_HOSTS`, with or without a copy.
- encaja's key only reads, opens only that bucket and is set for Production only. The log never has a key, the bucket's
  address or a file name.
- `aws4fetch` signs the request. It has no dependencies, and the AWS SDK is far larger for one call.

A copy is not a way around a refusal: extracto copies only from sites whose permission allows keeping copies.

## Consequences

- Homes with copies show photos even when the site refuses Vercel or its links expire, and use no processor time for resizing.
- A photo taken down stops at once in the view and in new answers. extracto deletes its files within the hour. Answers already
  kept end within the 13 hours of ADR 0028, or in minutes with its purge.
- If R2 is down, homes with copies show the tile until it is back. Homes are never hidden.
- extracto stops copying at 9 GB, because 10 GB are free. Above that, storage costs $0.0185 per GB a month from 2027-01-01.
- If a site changes a picture and keeps its address, the old copy stays.
- To stop using copies, remove the settings ([deploy guide](../deploy.md#8-extractos-homes)). encaja asks the sites again.
