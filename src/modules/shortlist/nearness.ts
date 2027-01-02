import type { Near, Needs } from "@/modules/needs/schema";
import { matchConfig } from "./match-config";
import type { Check, HomeDistance, Match, NearCounts } from "./schema";

const { distanceBandMeters, distanceRoundingMeters } = matchConfig;
export const positionNotStated = "ubicación exacta no indicada";
const metersPerKm = 1_000;
const lastBand = Number.MAX_SAFE_INTEGER;

export function distanceFromAskedPlace(
  { near }: Needs,
  listing: Match["listing"],
): HomeDistance | undefined {
  if (!near || listing.sharedBy === undefined) return undefined;
  return listing.distance?.place === near.place ? listing.distance : undefined;
}

export function nearOutcome(
  near: Near | undefined,
  distance: HomeDistance | undefined,
): Check["outcome"] {
  if (!near || !distance) return "unknown";
  if (distance.meters > near.maxMeters) return "broken";
  return distance.kind === "at_least" ? "unknown" : "met";
}

export function distanceBand(
  { near }: Needs,
  distance: HomeDistance | undefined,
): Pick<Match, "distanceBand"> {
  if (!near) return {};
  if (!distance || nearOutcome(near, distance) === "unknown")
    return { distanceBand: lastBand };
  return { distanceBand: Math.floor(distance.meters / distanceBandMeters) };
}

function hasNear({ checks }: Match, outcome: Check["outcome"]): boolean {
  return checks.some(
    (check) => check.need === "near" && check.outcome === outcome,
  );
}

export function isConfirmedNear(match: Match): boolean {
  return hasNear(match, "met");
}

export function countNear(
  { near }: Needs,
  matches: Match[],
): NearCounts | undefined {
  if (!near) return undefined;
  return {
    confirmed: matches.filter(isConfirmedNear).length,
    unconfirmed: matches.filter((match) => hasNear(match, "unknown")).length,
  };
}

function lengthText(meters: number): string {
  return meters < metersPerKm ? `${meters} m` : `${meters / metersPerKm} km`;
}

function roundedText(meters: number, round: (value: number) => number): string {
  return lengthText(
    round(meters / distanceRoundingMeters) * distanceRoundingMeters,
  );
}

export function ofPlace({ name }: Near): string {
  return name.startsWith("el ") ? `d${name}` : `de ${name}`;
}

export function maxDistanceText({ maxMeters }: Near): string {
  return lengthText(maxMeters);
}

export function nearNeedText(near: Near): string {
  return `A ${maxDistanceText(near)} o menos ${ofPlace(near)}`;
}

function startText({ kind, meters }: HomeDistance, isMet: boolean): string {
  if (kind === "at_least")
    return `Está a más de ${roundedText(meters, Math.floor)}`;
  if (meters < distanceRoundingMeters)
    return `A menos de ${lengthText(distanceRoundingMeters)}`;
  return `A unos ${roundedText(meters, isMet ? Math.round : Math.ceil)}`;
}

export function shortNearText(distance: HomeDistance, isMet: boolean): string {
  return distance.kind === "inside" ? "En la zona" : startText(distance, isMet);
}

export function nearText(
  near: Near,
  distance: HomeDistance,
  isMet: boolean,
): string {
  if (distance.kind === "inside") return `Está en ${near.name}`;
  const text = `${startText(distance, isMet)} ${ofPlace(near)}`;
  return isMet ? text : `${text} (pediste hasta ${maxDistanceText(near)})`;
}
