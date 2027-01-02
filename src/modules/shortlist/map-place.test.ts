import { describe, expect, it } from "vitest";
import { mapPlace } from "./map-place";

const queryOf = (home: Parameters<typeof mapPlace>[0]) =>
  new URL(mapPlace(home)!.url).searchParams.get("query");

const coordinates = {
  latitude: -12.000001234,
  longitude: -77.000005678,
  approximate: false,
};

describe("map place", () => {
  it("searches Google Maps without a key", () => {
    const url = new URL(
      mapPlace({ address: "Av. Inventada 123", district: "Lince" })!.url,
    );

    expect(url.origin + url.pathname).toBe(
      "https://www.google.com/maps/search/",
    );
    expect([...url.searchParams.keys()]).toEqual(["api", "query"]);
    expect(url.searchParams.get("api")).toBe("1");
  });

  it("searches the coordinates over the address, with every digit", () => {
    const home = {
      address: "Av. Inventada 123",
      district: "Lince",
      coordinates,
    };

    expect(queryOf(home)).toBe("-12.000001234,-77.000005678");
  });

  it("searches the address when the coordinates are approximate", () => {
    const home = {
      address: "Av. Inventada 123",
      district: "Lince",
      coordinates: { ...coordinates, approximate: true },
    };

    expect(queryOf(home)).toBe("Av. Inventada 123, Lince");
    expect(mapPlace(home)?.approximate).toBe(false);
  });

  it("says when the coordinates are approximate", () => {
    const place = mapPlace({
      district: "Lince",
      coordinates: { ...coordinates, approximate: true },
    });

    expect(place?.approximate).toBe(true);
  });

  it.each([
    ["Av. Inventada 123", "Lince", "Av. Inventada 123, Lince"],
    [
      "Av. Inventada 123, LINCE, Lima",
      "Lince",
      "Av. Inventada 123, LINCE, Lima",
    ],
    ["Calle Falsa 1\nBrena", "Breña", "Calle Falsa 1 Brena"],
    ["Av. Lima 123", "Lima", "Av. Lima 123, Lima"],
    ["Av. Inventada 123", null, "Av. Inventada 123"],
    [
      "Jr. Ñandú # 5 & 7,\r\n  piso 2",
      "Lince",
      "Jr. Ñandú # 5 & 7, piso 2, Lince",
    ],
  ])("searches %j in %s as %j", (address, district, query) => {
    expect(queryOf({ address, district })).toBe(query);
  });

  it("has no place without an address or coordinates", () => {
    expect(mapPlace({ address: null, district: "Lince" })).toBeUndefined();
  });
});
