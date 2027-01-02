import { z } from "zod";
import { buildConfig } from "./build-config";
import { signedSquareMeters, simplified } from "./distance";
import type { Place, Point, Shape } from "./schema";

const scale = 10 ** buildConfig.decimals;
const rounded = (degrees: number) => Math.round(degrees * scale) / scale;

const positionSchema = z
  .tuple([z.number(), z.number()])
  .transform(([lng, lat]): Point => [rounded(lat), rounded(lng)]);
const ringPoints = 4;
const pathSchema = z.array(positionSchema);

export const mapFeatureSchema = z.object({
  properties: z.record(z.string(), z.string()),
  geometry: z.discriminatedUnion("type", [
    z.object({ type: z.literal("Point"), coordinates: positionSchema }),
    z.object({ type: z.literal("LineString"), coordinates: pathSchema }),
    z.object({ type: z.literal("Polygon"), coordinates: z.array(pathSchema) }),
    z.object({
      type: z.literal("MultiPolygon"),
      coordinates: z.array(z.array(pathSchema)),
    }),
  ]),
});

export type MapFeature = z.infer<typeof mapFeatureSchema>;
export type NamedShape = Pick<Place, "name" | "kind" | "aliases" | "shape">;

function facing(ring: Point[], counterclockwise: boolean): Point[] {
  return signedSquareMeters(ring) > 0 === counterclockwise
    ? ring
    : ring.toReversed();
}

function simplifiedRing(ring: Point[]): Point[] {
  const fewer = simplified(ring, buildConfig.simplifyMeters);
  return fewer.length < ringPoints ? ring : fewer;
}

const areaPaths = (rings: Point[][]) =>
  rings.map((ring, index) => facing(simplifiedRing(ring), index === 0));

export function shapeOf({ geometry }: MapFeature): Shape {
  switch (geometry.type) {
    case "Point":
      return { type: "point", points: [[geometry.coordinates]] };
    case "LineString":
      return {
        type: "lines",
        points: [simplified(geometry.coordinates, buildConfig.simplifyMeters)],
      };
    case "Polygon":
      return { type: "areas", points: areaPaths(geometry.coordinates) };
    case "MultiPolygon":
      return { type: "areas", points: geometry.coordinates.flatMap(areaPaths) };
  }
}

function squareMetersOf({ type, points }: Shape): number {
  if (type !== "areas") return 0;
  return points.reduce((sum, ring) => sum + signedSquareMeters(ring), 0);
}

function displayName(name: string): string {
  return Object.entries(buildConfig.shortStreetTypes).reduce(
    (shown, [long, short]) =>
      shown.startsWith(`${long} `) ? short + shown.slice(long.length) : shown,
    name.trim(),
  );
}

function aliasesOf(tags: Record<string, string>): string[] {
  return buildConfig.aliasTags
    .flatMap((tag) => tags[tag]?.split(";") ?? [])
    .map((alias) => alias.trim())
    .filter(Boolean);
}

export function namedShapeOf(feature: MapFeature): NamedShape | null {
  const tags = feature.properties;
  const rule = buildConfig.kinds.find(({ tag, values }) =>
    values.includes(tags[tag] ?? ""),
  );
  if (!rule || !tags.name?.trim()) return null;

  const shape = shapeOf(feature);
  const isLine = shape.type === "lines";
  if (isLine !== (rule.kind === "street")) return null;
  const isLarge = squareMetersOf(shape) >= (rule.minSquareMeters ?? 0);
  if (!isLarge && !tags[buildConfig.notableTag]) return null;

  return {
    name: displayName(tags.name),
    kind: rule.kind,
    aliases: aliasesOf(tags),
    shape,
  };
}
