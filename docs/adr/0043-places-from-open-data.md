# 0043. Places come from our own file of open data

- **Status:** accepted; amends [ADR 0005](0005-ai-provider-and-models.md); extended by [ADR 0044](0044-rank-near-a-place.md)
- **Date:** 2027-01-02
- **Deciders:** Andrés approved the plan; details by the developer agent, unattended (codemaxxing)

## Context

People ask for homes "cerca a av. Rivera Navarrete" or "cerca al centro financiero". encaja only knows districts, so it
answers that it can't judge nearness. It has to turn the words into a position, in a public repo, without sending to
another company a phrase that may be someone's workplace or address.

## Options

1. **Our own file from OpenStreetMap.** Free, works offline and in tests, and has the real shape of streets and zones.
   Cons: gaps to measure, and we rebuild it by hand.
2. **A geocoding service** (Google, Mapbox). Good for addresses. Cons: cost per search, limits on storing positions, one
   point for a long avenue, and the phrase leaves encaja.
3. **Both**, the service only for misses. Cons: both sets of rules, and two behaviours to explain.

## Decision

Option 1. A service is considered only if too many usual phrases aren't found.

- **A file, not a table.** `places-lima.json` ships and rolls back with the code. Shapes lose the points that bend them by
  less than 5 m, which takes the file from 5.1 MB to 2.9 MB. Above 3 MB, simplify the shapes more or move it to a table.
- **Built by hand** with `pnpm places` ([guide](../places.md)). No new dependency, and CI never downloads a map.
- **Coverage:** main roads, zones, stations, universities, hospitals, malls and large parks of Lima and Callao. Small
  streets come later. `places-extra.json` has the aliases and zones that OpenStreetMap lacks.
- **The AI returns only words:** what the person said, possible official names and a district they said. Code finds the
  place and measures. This keeps the rule of ADR 0005: the AI never gives a position.
- **Finding a place:** first the exact name or alias of what was said, if it has the stated type of street and is in the
  stated district; then the suggested names too; then a small typo, only when one place fits. Accents, capitals and articles don't
  matter. A stated type ("av.", "estación") looks only among streets or stations. District names and common words
  ("aeropuerto", "parque") count only with a type. A stated district settles namesakes and leaves out places more than 5 km
  from it. If several still fit, all are returned so that encaja can ask.
- **Distance** is a straight line to the nearest point of a street, or to the edge of an area, and zero inside it. The
  map has only a point for 1,155 of the 1,480 zones and 12 of the 137 campuses: their distance is to that point.
- **Ids are kept.** Saved searches will store them, so the script refuses to drop or reuse one: a removed id is retired with
  its replacement.

## Consequences

- No cost, quota or outage per search, and the phrase goes nowhere beyond today's AI call.
- The two data files are under the ODbL, not the AGPL. Every page that shows a distance must credit OpenStreetMap.
- Places and homes are compared in memory and never stored together. Our reading is that the ODbL then doesn't reach
  the homes. This isn't legal advice.
- The same name twice in one district is one place with several parts: near any of them is near.
- New streets and names appear only after a rebuild.
- Of 61 usual phrases with a plausible official name suggested, 45 find one place, 12 fit several and 4 find none. In a
  second set of 21, 15 find one and 6 fit several. We wrote the phrases and the suggestions, so real use may differ.
