import { describe, expect, it } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import { sharedHome } from "./shared-home";

const listing = {
  sourceId: "invented-homes",
  code: "X-1",
  facts: nothingStated,
  url: null,
  importedAt: null,
  lastSeenAt: null,
  source: {
    name: "Invented Homes",
    allows: { photos: false, paidUse: false, assistant: false },
  },
};

describe("a shared home", () => {
  it("keeps the position its advert states", () => {
    const coordinates = {
      latitude: -12.1,
      longitude: -77.03,
      approximate: true,
    };

    expect(sharedHome({ ...listing, coordinates }).coordinates).toEqual(
      coordinates,
    );
    expect(sharedHome(listing)).not.toHaveProperty("coordinates");
  });
});
