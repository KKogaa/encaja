# 0042. Saving liked homes

- **Status:** accepted; departs from [ADR 0016](0016-match-alerts.md) and [ADR 0029](0029-comparison-keeps-shared-homes-by-id.md) for the minimum fields kept for a gone home
- **Date:** 2027-01-02
- **Deciders:** Andrés (approved 2027-01-02)

## Context

People want to save shared homes they like and return to them on `/guardados`. Earlier features that keep shared home
ids (alerts in [ADR 0016](0016-match-alerts.md) and comparisons in
[ADR 0029](0029-comparison-keeps-shared-homes-by-id.md)) store only the id, so a home that is unpublished or whose
site withdrew permission simply disappears. For saved homes, the person expects the item they saved to remain in
their list, clearly marked as no longer published, until they remove it themselves.

## Decision

Add a `saved_homes` table storing only:

- `ownerId` and `homeId` (composite primary key; `homeId` is `"<sourceId>/<code>"` as saved, never rewritten)
- `kind` (`home` or `room` in PR 1; later PRs add `sale` and `project`)
- `district` (our district slug, or `null` if not stated)
- `priceAmount` and `priceCurrency` (stored now for future price-change display; **never** shown when a home is gone)
- `savedAt`

Never store address, coordinates, photos, link, source name, listing text, or any other fact. Every read fetches live
facts, photos, repeated adverts and links from the home's source under `free` use and current permission checks.

Classification on read:

- **live:** row found and valid under an active permission.
- **gone:** permission missing, expired or withdrawn; or the read succeeded and there is no row. Shown as
  "Ya no está publicado en encaja" with only its kind, its district and the day it was saved — never the old price,
  address, photo, link or details.
- **not loaded:** source read failed, extracto is not configured, the row exists but fails validation, or
  `currentIds()` failed for an extracto home not found under its stored id. Never shown as gone.

Other rules:

- Saving is free, needs no saved needs, and allows up to 50 homes (gone ones included).
- Saving trusts only the id from the client: the server reads the active home and refuses pasted adverts, gone homes,
  and homes that could not be loaded.
- Stored ids are translated on read with `currentIds()` ([ADR 0041](0041-home-codes-can-change.md)). Joined homes
  appear once with the earliest `savedAt`; removing deletes every row matching the stored or current id.
- Undoing a removal (`Deshacer`) restores the home using its live read when available; otherwise it keeps only the
  kind, a valid district slug and a non-future `savedAt`, dropping the price.
- Deleting an account empties `saved_homes`. Saves check `isAccountDeleted` inside `inWriteTransaction()`.

Signed out, the browser keeps the same fields, also at most 50 homes, under `encaja:saved-homes:v1`:

- **Reading:** a public action takes the ids with their kind, district and date, never the price, and answers as above.
- **Moving:** after signing in, the first page with saved homes sends the copy. The server reads each home again and
  keeps the browser's kind, district and date only as it does for "Deshacer". Homes already saved are skipped, and the
  newest go first until the account has 50.
- **Repeating is safe:** the answer names the ids now in the account, and only those leave the browser. A lost answer is
  sent again on the next page.
- A copy that can't be read or written is reported and never overwritten.

## Consequences

- A withdrawn or unpublished home never exposes its old price, address, photo, link, or listing text.
- Because extracto's view drops unpublished homes and withdrawn sites in the same way, encaja uses wording that is true
  for both ("Ya no está publicado en encaja").
- A short outage that returns an empty view would briefly show homes as gone, but nothing is deleted automatically, so
  the next successful read restores them.
- Rolling back the browser copy leaves it unread, not lost.
- The price columns stay unused in the UI until price-change display is added, and cannot be backfilled later.
- Rolling back before the PR that added `saved_homes` stops account deletions from clearing it; after rolling forward
  again, delete any `saved_homes` rows whose owner's `accountMark` appears in `deleted_accounts`.
