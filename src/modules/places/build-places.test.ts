import { describe, expect, it } from "vitest";
import { buildConfig } from "./build-config";
import { buildPlaces, placesFileText } from "./build-places";
import { type MapFeature, mapFeatureSchema } from "./map-feature";
import { type PlacesExtra, type PlacesFile, placesFileSchema } from "./schema";

type LngLat = [number, number];

const side = 0.05;
const perRow = 10;

const square = (lng: number, lat: number, size: number): LngLat[] => [
  [lng, lat],
  [lng + size, lat],
  [lng + size, lat + size],
  [lng, lat + size],
  [lng, lat],
];

function feature(
  properties: Record<string, string>,
  type: string,
  coordinates: unknown,
): MapFeature {
  return mapFeatureSchema.parse({
    type: "Feature",
    properties,
    geometry: { type, coordinates },
  });
}

const district = (name: string, [lng, lat]: LngLat) =>
  feature(
    { boundary: "administrative", admin_level: "8", name },
    "MultiPolygon",
    [[square(lng, lat, side)]],
  );

const cornerOf = (name: string): LngLat => {
  const index = buildConfig.districts.indexOf(name);
  return [side * (index % perRow), side * Math.floor(index / perRow)];
};

const inDistrict = (name: string, lng: number, lat: number): LngLat => {
  const [west, south] = cornerOf(name);
  return [west + lng, south + lat];
};

const outlines = buildConfig.districts.map((name) =>
  district(name, cornerOf(name)),
);

const street = (name: string, ...path: LngLat[]) =>
  feature({ highway: "secondary", name }, "LineString", path);

const streetIn = (name: string, where: string, from = 0.01, to = 0.02) =>
  street(name, inDistrict(where, from, 0.02), inDistrict(where, to, 0.02));

const noExtra: PlacesExtra = {
  aliases: {},
  zones: [],
  skipped: [],
  retired: {},
};
const empty: PlacesFile = { places: [], retired: {} };

const build = (
  features: MapFeature[],
  extra: Partial<PlacesExtra> = {},
  previous = empty,
) =>
  buildPlaces([...outlines, ...features], { ...noExtra, ...extra }, previous);

describe("buildPlaces", () => {
  it("joins the stretches of a street into one place", () => {
    const { places } = build([
      streetIn("Avenida Ejemplo", "San Isidro", 0.01, 0.02),
      streetIn("Avenida Ejemplo", "San Isidro", 0.022, 0.03),
    ]);

    expect(places).toHaveLength(1);
    expect(places[0]).toMatchObject({
      id: "av-ejemplo-san-isidro",
      name: "Av. Ejemplo",
      kind: "street",
      districts: ["san-isidro"],
      shape: { type: "lines" },
    });
    expect(places[0]!.shape.points).toHaveLength(2);
  });

  it("keeps namesakes in different districts apart", () => {
    const { places } = build([
      streetIn("Jirón Ejemplo", "Barranco"),
      streetIn("Jirón Ejemplo", "Comas"),
    ]);

    expect(places.map(({ id, name }) => [id, name])).toEqual([
      ["jr-ejemplo-barranco", "Jr. Ejemplo"],
      ["jr-ejemplo-comas", "Jr. Ejemplo"],
    ]);
  });

  it("lists every district a street crosses, and the metres to those around", () => {
    const { places } = build([
      street(
        "Avenida Larga",
        inDistrict("Ate", 0.04, 0.02),
        inDistrict("Barranco", 0.01, 0.02),
      ),
    ]);

    expect(places[0]!.districts).toEqual(["ate", "barranco"]);
    expect(places[0]!.reach).toMatchObject({ ate: 0, barranco: 0 });
    expect(places[0]!.reach.brena).toBeGreaterThan(4_400);
    expect(places[0]!.reach.brena).toBeLessThan(4_500);
    expect(places[0]!.reach.comas).toBeUndefined();
  });

  it("prefers the outline of a place to its marker", () => {
    const tags = { amenity: "university", name: "Universidad Inventada" };
    const { places } = build([
      feature(tags, "Point", inDistrict("Lince", 0.021, 0.021)),
      feature({ ...tags, short_name: "UINV; La Inventada" }, "Polygon", [
        square(...inDistrict("Lince", 0.02, 0.02), 0.002),
      ]),
    ]);

    expect(places).toHaveLength(1);
    expect(places[0]).toMatchObject({
      kind: "campus",
      aliases: ["UINV", "La Inventada"],
      shape: { type: "areas" },
    });
  });

  it("keeps a station apart from the zone it is named after", () => {
    const at = inDistrict("Lince", 0.02, 0.02);
    const { places } = build([
      feature({ place: "quarter", name: "Ejemplo" }, "Point", at),
      feature({ railway: "station", name: "Ejemplo" }, "Point", at),
      feature(
        { public_transport: "station", name: "Estación Ejemplo" },
        "Point",
        at,
      ),
    ]);
    expect(places.map(({ id, kind }) => [id, kind])).toEqual([
      ["ejemplo-lince", "zone"],
      ["estacion-ejemplo-lince", "station"],
    ]);
  });

  it("leaves out what isn't a named place of Lima or Callao", () => {
    const park = (name: string, size: number) =>
      feature({ leisure: "park", name }, "Polygon", [
        square(...inDistrict("Lince", 0.02, 0.02), size),
      ]);
    const { places } = build([
      street("Avenida Lejana", [5, 5], [5.01, 5]),
      feature({ highway: "secondary" }, "LineString", [
        inDistrict("Lince", 0.01, 0.01),
        inDistrict("Lince", 0.02, 0.01),
      ]),
      feature({ highway: "residential", name: "Calle Chica" }, "LineString", [
        inDistrict("Lince", 0.01, 0.01),
        inDistrict("Lince", 0.02, 0.01),
      ]),
      feature(
        { place: "suburb", name: "Surco" },
        "Point",
        inDistrict("Santiago de Surco", 0.02, 0.02),
      ),
      park("Parque Chico", 0.0005),
      park("Parque Grande", 0.003),
    ]);

    expect(places.map(({ name }) => name)).toEqual(["Parque Grande"]);
  });

  it("keeps a small park that the map marks as notable", () => {
    const { places } = build([
      feature(
        { leisure: "park", name: "Parque Famoso", wikidata: "Q0" },
        "Polygon",
        [square(...inDistrict("Lince", 0.02, 0.02), 0.0005)],
      ),
    ]);
    expect(places.map(({ name }) => name)).toEqual(["Parque Famoso"]);
  });

  it("keeps another name only when half of the street has it", () => {
    const stretch = (from: number, tags: Record<string, string> = {}) =>
      feature(
        { highway: "secondary", name: "Avenida Ejemplo", ...tags },
        "LineString",
        [
          inDistrict("Lince", from, 0.02),
          inDistrict("Lince", from + 0.01, 0.02),
        ],
      );
    const { places } = build([
      stretch(0, { alt_name: "Avenida Usual;Avenida Rara" }),
      stretch(0.01, { alt_name: "Avenida Usual" }),
      stretch(0.02),
    ]);
    expect(places[0]!.aliases).toEqual(["Avenida Usual"]);
  });

  it("leaves out the names we skip", () => {
    const { places } = build([streetIn("Avenida Ejemplo", "San Isidro")], {
      skipped: ["Av. Ejemplo"],
    });
    expect(places).toEqual([]);
  });

  it("drops the points that don't bend a street, and keeps a tiny area whole", () => {
    const { places } = build([
      street(
        "Avenida Recta",
        inDistrict("Lince", 0.01, 0.02),
        inDistrict("Lince", 0.015, 0.02001),
        inDistrict("Lince", 0.02, 0.02),
        inDistrict("Lince", 0.02, 0.03),
      ),
      feature({ shop: "mall", name: "Galería Chica" }, "Polygon", [
        square(...inDistrict("Lince", 0.02, 0.02), 0.00003),
      ]),
    ]);
    expect(places.map(({ shape }) => shape.points[0]!.length)).toEqual([3, 5]);
  });

  it("uses the district of Lima, not its namesake elsewhere", () => {
    const { places } = buildPlaces(
      [
        district("San Isidro", [5, 5]),
        ...outlines,
        streetIn("Avenida Ejemplo", "San Isidro"),
      ],
      noExtra,
      empty,
    );
    expect(places[0]!.districts).toEqual(["san-isidro"]);
  });

  it("refuses a map without every district", () => {
    expect(() => buildPlaces(outlines.slice(1), noExtra, empty)).toThrow(
      "No outline for: Ancón",
    );
  });

  it("adds our zones and aliases", () => {
    const { places } = build([streetIn("Avenida Ejemplo", "San Isidro")], {
      aliases: { "av-ejemplo-san-isidro": ["La Ejemplar"] },
      zones: [
        {
          name: "Centro Inventado",
          aliases: ["El Centro"],
          outline: square(...inDistrict("San Isidro", 0.02, 0.02), 0.005)
            .slice(0, 4)
            .map(([lng, lat]) => [lat, lng]),
        },
      ],
    });

    expect(places).toHaveLength(2);
    expect(places[0]!.aliases).toEqual(["La Ejemplar"]);
    expect(places[1]).toMatchObject({
      id: "centro-inventado-san-isidro",
      kind: "zone",
      aliases: ["El Centro"],
    });
    expect(places[1]!.shape.points[0]).toHaveLength(5);
  });

  it("refuses an alias for no place and a zone outside every district", () => {
    const extra = {
      aliases: { "av-nada-lima": ["Nada"] },
      zones: [
        {
          name: "Zona Lejana",
          aliases: [],
          outline: [
            [5, 5],
            [5, 5.1],
            [5.1, 5],
          ] as [number, number][],
        },
      ],
    };
    expect(() => build([], extra)).toThrow(/av-nada-lima.*\n.*Zona Lejana/);
  });

  it("never drops or reuses an id silently", () => {
    const previous = build([streetIn("Avenida Vieja", "Lince")]);
    const renamed = [streetIn("Avenida Nueva", "Lince")];
    const retired = { "av-vieja-lince": "av-nueva-lince" };

    expect(() => build(renamed, {}, previous)).toThrow("av-vieja-lince");

    const rebuilt = build(renamed, { retired }, previous);
    expect(rebuilt.retired).toEqual(retired);

    expect(() => build(renamed, {}, rebuilt)).toThrow("av-vieja-lince");
    expect(() =>
      build([streetIn("Avenida Vieja", "Lince")], {
        retired: { "av-vieja-lince": null },
      }),
    ).toThrow("Retired ids in use");
    expect(() =>
      build([], { retired: { "av-vieja-lince": "av-nueva-lince" } }, previous),
    ).toThrow("Replacements that aren't places");
  });

  it("writes one place per line", () => {
    const built = build([
      streetIn("Avenida Ejemplo", "San Isidro"),
      streetIn("Avenida Nueva", "Lince"),
    ]);
    const text = placesFileText(built);

    expect(text.trimEnd().split("\n")).toHaveLength(4);
    expect(placesFileSchema.parse(JSON.parse(text))).toEqual(built);
  });
});
