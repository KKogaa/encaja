import type { Needs } from "@/modules/needs/schema";
import type { Facts } from "./schema";

type HomeKind = Facts["homeKind"];

export const homeKindLabels: Record<NonNullable<HomeKind>, string> = {
  whole_home: "Depa entero",
  private_room: "Habitación privada",
  shared_room: "Habitación compartida",
  shared_unclear: "Tipo por confirmar",
};

export function homeKindLabel(kind: HomeKind): string {
  return kind ? homeKindLabels[kind] : "Tipo por confirmar";
}

export function homeTitle(kind: HomeKind, district: string | null): string {
  const label = homeKindLabel(kind);
  return district
    ? `${label} en ${district}`
    : `${label}, distrito no indicado`;
}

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
