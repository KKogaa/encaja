import type { Needs } from "@/modules/needs/schema";
import type { Facts } from "./schema";

type HomeKind = Facts["homeKind"];

export function isRoom(kind: HomeKind): boolean {
  return kind !== null && kind !== "whole_home";
}

export function fitsKind(asked: Needs["homeKind"], kind: HomeKind): boolean {
  if (asked === "either") return true;
  return isRoom(kind) === (asked === "room");
}

export function asRoomFacts(facts: Facts): Facts {
  return isRoom(facts.homeKind) ? { ...facts, bedrooms: null } : facts;
}
