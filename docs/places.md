# Places

encaja knows the streets, zones and landmarks of Lima and Callao from two files in `src/modules/places/`:

| File                | What it has                                                                  | Who writes it |
| ------------------- | ---------------------------------------------------------------------------- | ------------- |
| `places-lima.json`  | Every place: names, districts, metres to each district up to 5 km, and shape | `pnpm places` |
| `places-extra.json` | Our aliases and zones, the map names we skip, and the retired ids            | By hand       |

The data comes from OpenStreetMap under the ODbL (`src/modules/places/LICENSE`). Decision:
[ADR 0043](adr/0043-places-from-open-data.md). A search with a place reads them ([ADR 0044](adr/0044-rank-near-a-place.md)); no screen can add one yet.

## Rebuild the file

By hand, not in CI. It needs Docker. Keep the map outside the repo; the steps use `~/encaja-map`.

1. Build an image with [osmium-tool](https://osmcode.org/osmium-tool/), once:

   ```bash
   docker build -t osmium-tool-local - <<'EOF'
   FROM debian:stable-slim
   RUN apt-get update && apt-get install -y --no-install-recommends osmium-tool && rm -rf /var/lib/apt/lists/*
   ENTRYPOINT ["osmium"]
   EOF
   ```

2. Download the map of Peru (about 260 MB) and check it:

   ```bash
   mkdir -p ~/encaja-map && cd ~/encaja-map
   curl -fLO https://download.geofabrik.de/south-america/peru-latest.osm.pbf
   curl -fLO https://download.geofabrik.de/south-america/peru-latest.osm.pbf.md5
   md5sum -c peru-latest.osm.pbf.md5
   ```

3. Keep only what the script reads (about 15 seconds):

   ```bash
   osmium() { docker run --rm --user "$(id -u):$(id -g)" -v ~/encaja-map:/data osmium-tool-local "$@"; }
   osmium tags-filter /data/peru-latest.osm.pbf \
     w/highway=motorway,trunk,primary,secondary,tertiary \
     nwr/place=suburb,quarter,neighbourhood \
     nwr/railway=station nwr/public_transport=station nwr/amenity=bus_station,university,hospital \
     nwr/shop=mall wr/leisure=park r/boundary=administrative \
     --overwrite -o /data/places.osm.pbf
   osmium export /data/places.osm.pbf -f geojsonseq --overwrite -o /data/places.geojsonseq
   ```

4. In the repo, build the file (under a minute) and check it:

   ```bash
   pnpm places ~/encaja-map/places.geojsonseq
   pnpm vitest run src/modules/places
   git diff --stat
   ```

The script prints how many places of each kind there are and the size. The map of 2027-01-01 gives 4,612 places and
2.92 MB: 2,293 streets, 1,480 zones, 502 landmarks, 200 stations and 137 campuses. Above 3 MB, raise `simplifyMeters` in
`build-config.ts` or move the data to a table (ADR 0043).
What counts as a place, and the distances used to build, are in `src/modules/places/build-config.ts`. A new tag there
also goes in the `osmium tags-filter` command.

The script writes nothing and says why when:

- a district has no outline in the map;
- an id of the current file is gone. Add it to `retired` with the id that replaces it, or `null` if none does. Never
  remove a retired id: saved searches may have it;
- an alias is for an id that doesn't exist, or a zone is outside every district.

## Add an alias or a zone

Edit `places-extra.json` and rebuild. Aliases go by place id. The outline of a zone is a list of
`[latitude, longitude]` corners; the last one doesn't repeat the first. `skipped` has names of the map to leave out.

```json
{
  "aliases": { "av-ejemplo-san-isidro": ["La Ejemplar"] },
  "zones": [
    {
      "name": "Zona Ejemplo",
      "aliases": ["El Ejemplo"],
      "outline": [
        [0.01, 0.01],
        [0.01, 0.02],
        [0.02, 0.02]
      ]
    }
  ],
  "skipped": ["Zona Mal Ubicada"],
  "retired": { "av-antigua-lima": "av-nueva-lima" }
}
```

## Still to do

- **Centro financiero**, San Isidro. The map has only a point, "Centro financiero de San Isidro", which would measure
  from its middle and not from its edge. It is in `skipped`, and the search doesn't find the place. Once the human confirms
  an outline, add it to `zones`; the point stays in `skipped`.
- **Places without an outline.** The map has only a point for 1,155 zones, 138 stations, 83 landmarks and 12 campuses.
  Their distance is to that point, never to an edge, and it isn't zero inside. `shape.type` is `point` for them.
- **The airport** (`aeroway=aerodrome`) isn't read, so "aeropuerto" isn't found.
- **Clinics** (`amenity=clinic`) aren't read, so "clínica Ricardo Palma" isn't found.
