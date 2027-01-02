import { describe, expect, it } from "vitest";
import { buildConfig } from "./build-config";
import { slugOf } from "./build-places";
import { findPlace } from "./data";
import { distanceTo } from "./distance";
import placesExtra from "./places-extra.json";
import placesFile from "./places-lima.json";
import { placesExtraSchema, placesFileSchema } from "./schema";

describe("the committed places", () => {
  it("are valid and inside Lima and Callao", () => {
    const covered = new Set(buildConfig.districts.map(slugOf));
    const { places, retired } = placesFileSchema.parse(placesFile);

    expect(
      places
        .filter(
          ({ districts }) => !districts.every((slug) => covered.has(slug)),
        )
        .map(({ id }) => id),
    ).toEqual([]);
    expect(placesExtraSchema.parse(placesExtra).retired).toEqual(retired);
  });

  it("have Av. Ricardo Rivera Navarrete, next to its corner with Javier Prado", () => {
    const found = findPlace("av. rivera navarrete", [], "san-isidro");
    if (found.status !== "found") throw new Error(found.status);

    expect(found.place.name).toBe("Av. Ricardo Rivera Navarrete");
    expect(distanceTo(found.place.shape, [-12.0914, -77.027])).toBeLessThan(30);
  });

  it("don't have a financial centre until its outline is confirmed", () => {
    expect(findPlace("centro financiero", [], "san-isidro")).toEqual({
      status: "not_found",
    });
  });
});
