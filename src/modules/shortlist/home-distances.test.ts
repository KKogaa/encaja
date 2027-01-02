// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Near } from "@/modules/needs/schema";
import type { Place } from "@/modules/places/schema";
import { withDistances } from "./home-distances";
import type { SharedHome } from "./schema";

const invented = {
  aliases: [],
  districts: ["san-isidro"],
  reach: { "san-isidro": 0, lince: 1_200 },
};
const avenue: Place = {
  ...invented,
  id: "av-inventada",
  name: "Av. Inventada",
  kind: "street",
  shape: {
    type: "lines",
    points: [
      [
        [-12.1, -77.05],
        [-12.1, -77.01],
      ],
    ],
  },
};
const park: Place = {
  ...invented,
  id: "parque-inventado",
  name: "Parque Inventado",
  kind: "landmark",
  shape: {
    type: "areas",
    points: [
      [
        [-12.11, -77.04],
        [-12.11, -77.02],
        [-12.09, -77.02],
        [-12.09, -77.04],
        [-12.11, -77.04],
      ],
    ],
  },
};
vi.mock("@/modules/places/data", () => ({
  placeById: (id: string) => [avenue, park].find((place) => place.id === id),
}));

const districts = [
  { slug: "san-isidro", name: "San Isidro" },
  { slug: "lince", name: "Lince" },
  { slug: "ancon", name: "Ancón" },
];

function near(place: string, maxMeters = 1_000): Near {
  return { place, name: "Nombre", maxMeters, priority: "must" };
}

function home(
  coordinates: SharedHome["coordinates"],
  district: string | null = "San Isidro",
): SharedHome {
  return {
    id: "test-agency/a",
    facts: { ...nothingStated, district },
    source: { url: null },
    sharedBy: "Inmobiliaria de Prueba",
    ...(coordinates && { coordinates }),
  };
}

function at(latitude: number, longitude: number) {
  return { latitude, longitude, approximate: false };
}

async function distance(place: string, listing: SharedHome) {
  const { listings } = await withDistances({
    needs: { near: near(place) },
    listings: [listing],
    districts,
  });
  return listings[0]?.distance;
}

describe("withDistances", () => {
  it("measures a street from its nearest point, not its middle or corners", async () => {
    const measured = await distance("av-inventada", home(at(-12.105, -77.045)));

    expect(measured).toMatchObject({ place: "av-inventada", kind: "measured" });
    expect(measured?.meters).toBeGreaterThan(540);
    expect(measured?.meters).toBeLessThan(570);
  });

  it("measures a zone from its edge, and nothing inside it", async () => {
    const outside = await distance(
      "parque-inventado",
      home(at(-12.115, -77.03)),
    );

    expect(outside?.meters).toBeGreaterThan(540);
    expect(outside?.meters).toBeLessThan(570);
    expect(await distance("parque-inventado", home(at(-12.1, -77.03)))).toEqual(
      { place: "parque-inventado", meters: 0, kind: "inside" },
    );
  });

  it.each([
    ["Lince", 1_200],
    ["Ancón", 5_001],
  ])(
    "knows only how near %s starts without a position",
    async (name, meters) => {
      expect(await distance("av-inventada", home(undefined, name))).toEqual({
        place: "av-inventada",
        meters,
        kind: "at_least",
      });
    },
  );

  it("knows nothing about a home without a position or a district", async () => {
    expect(
      await distance("av-inventada", home(undefined, null)),
    ).toBeUndefined();
  });

  it.each([
    [["lince"], 1_000, true],
    [["lince"], 1_200, undefined],
    [["lince", "san-isidro"], 1_000, undefined],
  ])("says whether %j lie beyond %i m", async (slugs, maxMeters, expected) => {
    const { outOfReach } = await withDistances({
      needs: {
        near: near("av-inventada", maxMeters),
        districts: { slugs, priority: "must" },
      },
      listings: [],
      districts,
    });

    expect(outOfReach).toBe(expected);
  });

  it.each([
    ["without a place", {}],
    ["for a place that is no longer in the file", { near: near("retirado") }],
  ])("leaves the homes as they are %s", async (_case, needs) => {
    const listings = [home(at(-12.1, -77.03))];
    const search = { needs, listings, districts };

    expect(await withDistances(search)).toBe(search);
  });
});
