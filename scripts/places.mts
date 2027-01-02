import { createReadStream } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { buildPlaces, placesFileText } from "@/modules/places/build-places";
import {
  type MapFeature,
  mapFeatureSchema,
} from "@/modules/places/map-feature";
import { placesExtraSchema, placesFileSchema } from "@/modules/places/schema";

const folder = new URL("../src/modules/places/", import.meta.url);
const placesPath = new URL("places-lima.json", folder);
const extraPath = new URL("places-extra.json", folder);

const recordSeparator = "\u001e";

const [mapPath] = process.argv.slice(2);
if (!mapPath) {
  console.error("Usage: pnpm places <file.geojsonseq> (docs/places.md)");
  process.exit(1);
}

const features: MapFeature[] = [];
for await (const line of createInterface({
  input: createReadStream(mapPath),
})) {
  const json = line.replace(recordSeparator, "");
  features.push(mapFeatureSchema.parse(JSON.parse(json)));
}

const built = buildPlaces(
  features,
  placesExtraSchema.parse(JSON.parse(await readFile(extraPath, "utf8"))),
  placesFileSchema.parse(JSON.parse(await readFile(placesPath, "utf8"))),
);
const text = placesFileText(built);
await writeFile(placesPath, text);

const kinds = Map.groupBy(built.places, ({ kind }) => kind);
for (const [kind, places] of kinds) console.log(`${kind}: ${places.length}`);
console.log(`${(Buffer.byteLength(text) / 1e6).toFixed(2)} MB`);
