# 0040. Photos of new projects

- **Status:** accepted; amends [ADR 0028](0028-photos-through-encaja.md) and [ADR 0038](0038-reading-extracto-projects.md)
- **Date:** 2027-01-01
- **Deciders:** the developer agent, unattended (codemaxxing); Andrés confirms or reverts it

## Context

New building projects get photos, shown as a home's are. extracto publishes them in `encaja_project_photos_v1`
(`code`, `position`, `url`, `source`, `copy_id`), with the meaning of `encaja_home_photos_v1`. A project's code
is not safe in a path: it has `:` and `.`.

## Options

1. **A second route.** Cons: the checks, headers and cache times twice.
2. **The same route, with the project's code written so that it fits.** Cons: a longer address.

## Decision

Option 2.

- The address is `/fotos/p_<code in base64url>/<id>/<width>`. Home codes are lowercase letters, so a `_` never
  starts one. The route decodes the code and accepts only the one spelling encaja writes, for codes of at most
  150 printable ASCII characters. A longer code has no photos.
- Photos of projects need `allowPhotos` on `extracto-projects`; homes' photos keep needing it on `extracto`.
  Neither permission covers the other.
- Hosts, site names, copies, sizes, checks and cache times are those of ADRs 0028, 0030 and 0039.
- The cache tag is `foto-` and the address's first part, such as `foto-p_…`.

## Consequences

- One variable, `EXTRACTO_PHOTO_HOSTS`, names the sites of homes and projects.
- Until extracto publishes the view, projects show without photos and the log says `Extracto photos unavailable`.
