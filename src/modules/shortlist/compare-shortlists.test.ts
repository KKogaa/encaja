import { describe, expect, it } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Facts } from "@/modules/listings/schema";
import type { Needs } from "@/modules/needs/schema";
import { changedNeeds, compareShortlists } from "./compare-shortlists";
import { rankListings } from "./rank-listings";

const districts = [{ slug: "lince", name: "Lince" }];
const needs: Needs = {
  budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};
const rooms: Needs = { ...needs, homeKind: "room" };

function matches(asked: Needs, homeKind: Facts["homeKind"]) {
  const listing = {
    id: "test-agency/A",
    facts: {
      ...nothingStated,
      rent: { amount: 900, currency: "PEN" as const },
      maintenance: "included" as const,
      district: "Lince",
      homeKind,
    },
    source: { url: null },
    sharedBy: "Inmobiliaria de Prueba",
  };
  const { result } = rankListings({
    needs: asked,
    listings: [listing],
    districts,
    rate: null,
  });
  return result.status === "ranked" ? result.matches : [];
}

function dropped(before: Needs, after: Needs, kind: Facts["homeKind"]) {
  return compareShortlists({
    before,
    after,
    previousMatches: matches(before, kind),
    matches: [],
    districts,
    rate: null,
    hasShortlist: true,
  }).dropped;
}

describe("changedNeeds", () => {
  it("names a change of only what is rented", () => {
    expect(changedNeeds(needs, rooms, districts)).toEqual([
      {
        label: "Tipo de alquiler",
        before: "depa entero",
        after: "habitación",
      },
    ]);
  });

  it("names an appliance added to the search", () => {
    const after: Needs = { ...needs, washingMachine: { priority: "nice" } };

    expect(changedNeeds(needs, after, districts)).toMatchObject([
      { label: "Lavadora", after: expect.stringContaining("sí") },
    ]);
  });

  it("finds no change between equal searches", () => {
    expect(changedNeeds(needs, needs, districts)).toEqual([]);
    expect(changedNeeds(rooms, rooms, districts)).toEqual([]);
  });
});

describe("compareShortlists", () => {
  const many = (rents: number[]) => {
    const { result } = rankListings(
      {
        needs,
        listings: rents.map((amount) => ({
          id: `test-agency/${amount}`,
          facts: {
            ...nothingStated,
            rent: { amount, currency: "PEN" as const },
            maintenance: "included" as const,
            district: "Lince",
          },
          source: { url: null },
          sharedBy: "Inmobiliaria de Prueba",
        })),
        districts,
        rate: null,
      },
      undefined,
      20,
    );
    return result.status === "ranked" ? result.matches : [];
  };
  const left = (previousMatches: ReturnType<typeof many>, kept: number[]) =>
    compareShortlists({
      before: needs,
      after: { ...needs, balcony: { priority: "nice" } },
      previousMatches,
      matches: many(kept),
      districts,
      rate: null,
      hasShortlist: true,
    }).dropped;

  it("says a home is out of the first 20, not out of the first five", () => {
    expect(left(many([900]), [800])).toEqual([
      "Tipo por confirmar en Lince · S/ 900: quedó fuera de las primeras 20",
    ]);
  });

  it("does not report a home that only moved down the list", () => {
    const rents = Array.from({ length: 12 }, (_, n) => 900 + n);

    expect(left(many([910]), rents)).toEqual([]);
  });

  it("names five of the homes that left and counts the rest", () => {
    const rents = Array.from({ length: 8 }, (_, n) => 900 + n);

    const dropped = left(many(rents), [800]);

    expect(dropped).toHaveLength(6);
    expect(dropped.at(-1)).toBe("y 3 más");
  });

  it.each([
    [
      "a whole home left out of a room search",
      needs,
      rooms,
      "whole_home",
      "Depa entero en Lince · S/ 900: no cumple Tipo de alquiler",
    ],
    [
      "a room left out of a whole-home search",
      rooms,
      needs,
      "private_room",
      "Habitación privada en Lince · S/ 900: no cumple Tipo de alquiler",
    ],
  ] as const)("says why it dropped %s", (_, before, after, kind, expected) => {
    expect(dropped(before, after, kind)).toEqual([expected]);
  });

  it("doesn't blame the list's length when a new place drops a home", () => {
    const near = {
      place: "parque-inventado",
      name: "el Parque Inventado",
      maxMeters: 1_000,
      priority: "must",
    } as const;

    expect(dropped(needs, { ...needs, near }, "whole_home")).toEqual([
      "Depa entero en Lince · S/ 900: salió de la lista al buscar cerca del Parque Inventado",
    ]);
  });
});
