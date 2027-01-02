import { comparable, districtFinder } from "@/modules/districts/find-district";
import { buildConfig } from "./build-config";
import { distanceTo, metersBetweenCorners } from "./distance";
import {
  type MapFeature,
  type NamedShape,
  namedShapeOf,
  shapeOf,
} from "./map-feature";
import {
  type Place,
  type PlacesExtra,
  type PlacesFile,
  type Point,
  type Shape,
  placesFileSchema,
} from "./schema";

type Outline = { slug: string; shape: Shape };
type Box = { slug: string; shape: Shape; low: Point; high: Point };

export const slugOf = (name: string) =>
  comparable(name)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function slugOfPlace({ name, kind }: NamedShape): string {
  const slug = slugOf(name);
  const isBare =
    kind === "station" && !slug.startsWith(buildConfig.stationSlug);
  return isBare ? buildConfig.stationSlug + slug : slug;
}

const findDistrict = districtFinder(
  buildConfig.districts.map((name) => ({ slug: slugOf(name), name })),
);

const smallest = (values: number[]) =>
  values.reduce((least, value) => Math.min(least, value), Infinity);
const largest = (values: number[]) =>
  values.reduce((most, value) => Math.max(most, value), -Infinity);

function boxed({ slug, shape }: Outline): Box {
  const lats = shape.points.flat().map(([lat]) => lat);
  const lngs = shape.points.flat().map(([, lng]) => lng);
  return {
    slug,
    shape,
    low: [smallest(lats), smallest(lngs)],
    high: [largest(lats), largest(lngs)],
  };
}

function isNearBox({ low, high }: Box, shape: Shape, meters: number): boolean {
  const clamp = (value: number, axis: 0 | 1) =>
    Math.min(high[axis], Math.max(low[axis], value));
  return shape.points.flat().some(([lat, lng]) => {
    const nearest: Point = [clamp(lat, 0), clamp(lng, 1)];
    return (
      distanceTo({ type: "point", points: [[nearest]] }, [lat, lng]) <= meters
    );
  });
}

function districtOutlines(features: MapFeature[]): Box[] {
  const outlines = features.flatMap((feature): Outline[] => {
    const { boundary, admin_level, name = "" } = feature.properties;
    const district = findDistrict(name);
    const shape = shapeOf(feature);
    const isOutline =
      boundary === "administrative" &&
      admin_level === buildConfig.districtLevel &&
      shape.type === "areas";
    return isOutline && district ? [{ slug: district.slug, shape }] : [];
  });
  const anchor = outlines.find(
    ({ slug }) => slug === buildConfig.anchorDistrict,
  );
  const metersAway = ({ shape }: Outline) =>
    anchor ? distanceTo(anchor.shape, shape.points[0]![0]!) : Infinity;

  const found = buildConfig.districts.map((name) => {
    const [nearest] = outlines
      .filter(({ slug }) => slug === slugOf(name))
      .filter((outline) => metersAway(outline) <= buildConfig.metersFromAnchor)
      .sort((one, other) => metersAway(one) - metersAway(other));
    return { name, nearest };
  });
  const missing = found.filter(({ nearest }) => !nearest);
  if (missing.length > 0) {
    throw new Error(
      `No outline for: ${missing.map(({ name }) => name).join(", ")}`,
    );
  }
  return found.flatMap(({ nearest }) => (nearest ? [boxed(nearest)] : []));
}

function joinNear(groups: NamedShape[][], part: NamedShape): NamedShape[][] {
  const byNearness = Map.groupBy(groups, (group) =>
    group.some(
      ({ shape }) =>
        metersBetweenCorners(shape, part.shape) <= buildConfig.samePlaceMeters,
    ),
  );
  const near = byNearness.get(true) ?? [];
  return [...(byNearness.get(false) ?? []), [part, ...near.flat()]];
}

function usualAliases(parts: NamedShape[]): string[] {
  const aliases = parts.flatMap((part) => [...new Set(part.aliases)]);
  const fewest = parts.length * buildConfig.aliasShare;
  return [...Map.groupBy(aliases, (alias) => alias).values()]
    .filter((same) => same.length >= fewest)
    .map(([alias]) => alias!);
}

function mergeParts(parts: NamedShape[]): NamedShape {
  const kept =
    (["areas", "lines", "point"] as const)
      .map((type) => parts.filter(({ shape }) => shape.type === type))
      .find((sameType) => sameType.length > 0) ?? parts;
  const { name, kind, shape } = kept[0]!;
  return {
    name,
    kind,
    aliases: usualAliases(parts),
    shape: {
      type: shape.type,
      points: kept.flatMap((part) => part.shape.points),
    },
  };
}

function reachOf(shape: Shape, districts: Box[]): [string, number][] {
  return districts
    .filter((box) => isNearBox(box, shape, 2 * buildConfig.reachMeters))
    .map((box): [string, number] => [
      box.slug,
      Math.floor(metersBetweenCorners(shape, box.shape)),
    ])
    .filter(([, meters]) => meters <= buildConfig.reachMeters);
}

function toPlaces(part: NamedShape, districts: Box[]): Place[] {
  const reach = reachOf(part.shape, districts);
  const inside = reach
    .filter(([, meters]) => meters <= buildConfig.borderMeters)
    .map(([slug]) => slug)
    .sort();
  if (inside.length === 0) return [];
  return [
    {
      id: `${slugOfPlace(part)}-${inside[0]}`,
      name: part.name,
      kind: part.kind,
      aliases: part.aliases,
      districts: inside,
      reach: Object.fromEntries(reach),
      shape: part.shape,
    },
  ];
}

function withAliases(place: Place, extra: PlacesExtra): Place {
  const aliases = [...place.aliases, ...(extra.aliases[place.id] ?? [])];
  return {
    ...place,
    aliases: [...new Set(aliases)].filter((alias) => alias !== place.name),
  };
}

function problemsOf(
  places: Place[],
  extra: PlacesExtra,
  previous: PlacesFile,
): string[] {
  const ids = new Set(places.map(({ id }) => id));
  const names = new Set(places.map(({ name }) => name));
  const previousIds = [
    ...previous.places.map(({ id }) => id),
    ...Object.keys(previous.retired),
  ];
  return [
    ...previousIds
      .filter((id) => !ids.has(id) && !(id in extra.retired))
      .map((id) => `${id} is gone: add it to "retired"`),
    ...Object.keys(extra.aliases)
      .filter((id) => !ids.has(id))
      .map((id) => `${id} has aliases but isn't a place`),
    ...extra.zones
      .filter(({ name }) => !names.has(name))
      .map(({ name }) => `${name} is outside every district`),
  ];
}

export function buildPlaces(
  features: MapFeature[],
  extra: PlacesExtra,
  previous: PlacesFile,
): PlacesFile {
  const districts = districtOutlines(features);
  const ownZones = extra.zones.map(
    ({ name, aliases, outline }): NamedShape => ({
      name,
      kind: "zone",
      aliases,
      shape: { type: "areas", points: [[...outline, outline[0]!]] },
    }),
  );
  const named = features
    .flatMap((feature) => namedShapeOf(feature) ?? [])
    .filter(({ kind, name }) => kind !== "zone" || !findDistrict(name))
    .filter(({ name }) => !extra.skipped.includes(name))
    .filter(({ shape }) => districts.some((box) => isNearBox(box, shape, 0)));

  const sameName = Map.groupBy([...ownZones, ...named], slugOfPlace);
  const located = [...sameName.values()]
    .flatMap((parts) => parts.reduce(joinNear, []))
    .flatMap((parts) => toPlaces(mergeParts(parts), districts));
  const places = [...Map.groupBy(located, ({ id }) => id).values()]
    .flatMap((parts) =>
      parts.length > 1 ? toPlaces(mergeParts(parts), districts) : parts,
    )
    .map((place) => withAliases(place, extra))
    .sort((one, other) => one.id.localeCompare(other.id, "en"));

  const problems = problemsOf(places, extra, previous);
  if (problems.length > 0) throw new Error(problems.join("\n"));
  return placesFileSchema.parse({ places, retired: extra.retired });
}

export function placesFileText({ places, retired }: PlacesFile): string {
  const lines = places.map((place) => JSON.stringify(place)).join(",\n");
  return `{"places":[\n${lines}\n],"retired":${JSON.stringify(retired)}}\n`;
}
