# 30. Name a photo site in the host list

Status: accepted (2026-12-26)

## Context

A site's owner can allow photos and ask to be named next to them (#140). ADR 0028 keeps the allowed hosts in
`EXTRACTO_PHOTO_HOSTS`, outside the repo, because they show who gave permission. The names do too.

## Decision

An entry of `EXTRACTO_PHOTO_HOSTS` may end in `=<name>`: `fotos.example.com=Portal Ejemplo`. A home whose photos come
from that host says "Fotos: <name>" under its photos and in the full-screen view, with the link to the advert. An
entry without a name shows none. The rest of ADR 0028 is unchanged, including that one wrong entry turns every
photo off.

## Consequences

- One variable holds both, set by the same person at the same time.
- A version older than this one reads a named entry as wrong and serves no photo. Add names only after the release.
