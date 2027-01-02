import { describe, expect, it } from "vitest";
import { placeFinder } from "./find-place";
import type { Place } from "./schema";

function place(
  id: string,
  name: string,
  districts: string[],
  aliases: string[] = [],
): Place {
  return {
    id,
    name,
    kind: "street",
    aliases,
    districts,
    reach: {
      ...Object.fromEntries(districts.map((district) => [district, 0])),
      lince: 900,
    },
    shape: { type: "point", points: [[[0, 0]]] },
  };
}

const navarrete = place(
  "av-ricardo-rivera-navarrete-san-isidro",
  "Av. Ricardo Rivera Navarrete",
  ["san-isidro"],
  ["Rivera Navarrete"],
);
const center = place(
  "centro-financiero-san-isidro",
  "Centro Financiero",
  ["san-isidro"],
  ["Centro Empresarial"],
);
const grauBarranco = place("av-grau-barranco", "Av. Grau", ["barranco"]);
const grauLima = place("av-grau-la-victoria", "Av. Grau", [
  "la-victoria",
  "lima",
]);
const july = place("av-28-de-julio-miraflores", "Av. 28 de Julio", [
  "miraflores",
]);
const pardo = place("av-jose-pardo-miraflores", "Av. José Pardo", [
  "miraflores",
]);
const prado = place("av-jose-prado-ate", "Av. José Prado", ["ate"]);

const station = {
  ...place("benavides-miraflores", "Benavides", ["miraflores"]),
  kind: "station" as const,
};
const benavides = place("av-alfredo-benavides", "Av. Alfredo Benavides", [
  "miraflores",
]);
const arequipa = place("av-arequipa-lima", "Av. Arequipa", ["lima"]);
const otherArequipa = place("jr-arequipa-ate", "Jr. Arequipa", ["ate"]);
const onceArequipa = place(
  "av-huachipa-lurigancho",
  "Av. Huachipa",
  ["lurigancho"],
  ["Av. Arequipa"],
);

const { findPlace, placeById } = placeFinder({
  places: [
    navarrete,
    center,
    grauBarranco,
    grauLima,
    july,
    pardo,
    prado,
    station,
    benavides,
    arequipa,
    otherArequipa,
    onceArequipa,
  ],
  retired: { "av-navarrete-lince": navarrete.id, "av-gone-lima": null },
});

const notFound = { status: "not_found" };

describe("findPlace", () => {
  it.each([
    "av. rivera navarrete",
    "Avenida Rivera Navarrete",
    "la avenida rivera navarrete",
    "AV.RICARDO RIVERA NAVARRETE",
    "calle Ricardo  Rivera-Navarrete",
    "jr. rivera navarréte",
  ])("understands %s", (said) => {
    expect(findPlace(said, [])).toEqual({ status: "found", place: navarrete });
  });

  it("understands a zone by its name and by another name for it", () => {
    const found = { status: "found", place: center };
    expect(findPlace("centro financiero", [])).toEqual(found);
    expect(findPlace("centro empresarial", [])).toEqual(found);
  });

  it("uses the suggested official names when what was said isn't a name", () => {
    expect(
      findPlace("la calle de los bancos", ["Av. Rivera Navarrete"]),
    ).toEqual({ status: "found", place: navarrete });
  });

  it("trusts what was said over the suggested names", () => {
    expect(findPlace("centro financiero", ["Av. Rivera Navarrete"])).toEqual({
      status: "found",
      place: center,
    });
  });

  it("returns every namesake with its districts", () => {
    expect(findPlace("av. Grau", [])).toEqual({
      status: "ambiguous",
      places: [grauBarranco, grauLima],
    });
  });

  it("settles namesakes with the district", () => {
    expect(findPlace("av. Grau", [], "lima")).toEqual({
      status: "found",
      place: grauLima,
    });
  });

  it("finds a place up to 5 km from the stated district, not beyond", () => {
    expect(findPlace("rivera navarrete", [], "lince")).toEqual({
      status: "found",
      place: navarrete,
    });
    expect(findPlace("rivera navarrete", [], "comas")).toEqual(notFound);
  });

  it("offers the suggested names too when what was said fits several places", () => {
    expect(findPlace("grau", ["Av. José Prado"])).toEqual({
      status: "ambiguous",
      places: [grauBarranco, grauLima, prado],
    });
  });

  it("ignores the article", () => {
    expect(findPlace("el centro financiero", [])).toEqual({
      status: "found",
      place: center,
    });
  });

  it.each(["av. rivera navarete", "ribera navarete", "sentro financiero"])(
    "accepts the typo in %s",
    (said) => {
      expect(findPlace(said, []).status).toBe("found");
    },
  );

  it("looks only among streets, or stations, when the type is said", () => {
    expect(findPlace("estación benavides", [])).toEqual({
      status: "found",
      place: station,
    });
    expect(findPlace("av. benavides", ["Avenida Alfredo Benavides"])).toEqual({
      status: "found",
      place: benavides,
    });
  });

  it("settles namesakes with the type of street, and the name before an alias", () => {
    expect(findPlace("av. arequipa", [])).toEqual({
      status: "found",
      place: arequipa,
    });
    expect(findPlace("arequipa", []).status).toBe("ambiguous");
  });

  it("accepts a typo only when one place wins", () => {
    expect(findPlace("jose parado", [])).toEqual(notFound);
    expect(findPlace("jose parado", [], "ate")).toEqual({
      status: "found",
      place: prado,
    });
  });

  it.each([
    ["a short name", "graus"],
    ["another number", "av. 27 de julio"],
    ["an unknown place", "mi trabajo"],
    ["only a street type", "avenida"],
    ["nothing", "  "],
  ])("doesn't guess from %s", (_, said) => {
    expect(findPlace(said, [])).toEqual(notFound);
  });
});

describe("placeById", () => {
  it("finds a place, and the replacement of a retired one", () => {
    expect(placeById(center.id)).toEqual(center);
    expect(placeById("av-navarrete-lince")).toEqual(navarrete);
  });

  it("finds nothing for an unknown id or one without a replacement", () => {
    expect(placeById("av-gone-lima")).toBeUndefined();
    expect(placeById("nowhere")).toBeUndefined();
  });
});
