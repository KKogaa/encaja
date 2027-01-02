import { placesConfig } from "./places-config";
import type { Point, Shape } from "./schema";

type Flat = { x: number; y: number };

function flattenAround([lat, lng]: Point) {
  const metersPerLng =
    placesConfig.metersPerDegree * Math.cos((lat * Math.PI) / 180);
  return ([pointLat, pointLng]: Point): Flat => ({
    x: (pointLng - lng) * metersPerLng,
    y: (pointLat - lat) * placesConfig.metersPerDegree,
  });
}

function metersToSegment(from: Flat, start: Flat, end: Flat): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const squared = dx * dx + dy * dy;
  const along =
    squared && ((from.x - start.x) * dx + (from.y - start.y) * dy) / squared;
  const nearest = Math.min(1, Math.max(0, along));
  return Math.hypot(
    start.x + nearest * dx - from.x,
    start.y + nearest * dy - from.y,
  );
}

function metersToPath(from: Flat, path: Flat[]): number {
  let least = Infinity;
  for (let index = 0; index < path.length; index += 1) {
    const end = path[index]!;
    const start = path[index - 1] ?? end;
    least = Math.min(least, metersToSegment(from, start, end));
  }
  return least;
}

function turnsAround(from: Flat, ring: Flat[]): number {
  let turns = 0;
  for (let index = 1; index < ring.length; index += 1) {
    const start = ring[index - 1]!;
    const end = ring[index]!;
    const side =
      (end.x - start.x) * (from.y - start.y) -
      (from.x - start.x) * (end.y - start.y);
    if (start.y <= from.y && end.y > from.y && side > 0) turns += 1;
    if (start.y > from.y && end.y <= from.y && side < 0) turns -= 1;
  }
  return turns;
}

function metersToPaths(
  from: Flat,
  type: Shape["type"],
  paths: Flat[][],
): number {
  const isInside =
    type === "areas" &&
    paths.reduce((turns, ring) => turns + turnsAround(from, ring), 0) !== 0;
  if (isInside) return 0;
  return paths.reduce(
    (least, path) => Math.min(least, metersToPath(from, path)),
    Infinity,
  );
}

export function distanceTo(shape: Shape, home: Point): number {
  const flatten = flattenAround(home);
  const paths = shape.points.map((path) => path.map(flatten));
  return metersToPaths(flatten(home), shape.type, paths);
}

export function metersBetweenCorners(one: Shape, other: Shape): number {
  const flatten = flattenAround(one.points[0]![0]!);
  const flatPaths = ({ points }: Shape) =>
    points.map((path) => path.map(flatten));
  const onePaths = flatPaths(one);
  const otherPaths = flatPaths(other);
  return Math.min(
    ...[
      onePaths.flat().map((at) => metersToPaths(at, other.type, otherPaths)),
      otherPaths.flat().map((at) => metersToPaths(at, one.type, onePaths)),
    ].map((meters) => meters.reduce((a, b) => Math.min(a, b), Infinity)),
  );
}

export function simplified(path: Point[], meters: number): Point[] {
  const start = path[0]!;
  const end = path.at(-1)!;
  const flatten = flattenAround(start);
  const bends = path.map((point) =>
    metersToSegment(flatten(point), flatten(start), flatten(end)),
  );
  const most = bends.reduce((a, b) => Math.max(a, b), 0);
  if (most <= meters) return [start, end];
  const corner = bends.indexOf(most);
  return [
    ...simplified(path.slice(0, corner + 1), meters),
    ...simplified(path.slice(corner), meters).slice(1),
  ];
}

export function signedSquareMeters(ring: Point[]): number {
  const flat = ring.map(flattenAround(ring[0]!));
  const doubled = flat.reduce((sum, { x, y }, index) => {
    const next = flat[index + 1] ?? { x: 0, y: 0 };
    return sum + x * next.y - next.x * y;
  }, 0);
  return doubled / 2;
}
