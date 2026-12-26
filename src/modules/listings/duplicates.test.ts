import { describe, expect, it } from "vitest";
import { nothingStated } from "./correct-facts";
import { duplicatePosition, mergeListings } from "./duplicates";
import type { Facts, Listing } from "./schema";

const facts: Facts = {
  ...nothingStated,
  rent: { amount: 2000, currency: "PEN" },
  maintenance: null,
  areaM2: 60,
  bedrooms: 2,
  district: "Lince",
};

function listing(change: Partial<Facts> = {}): Listing {
  return {
    facts: { ...facts, ...change },
    providedByRenter: [],
    source: { kind: "pasted", permission: "none", url: null },
  };
}

function soles(amount: number) {
  return { amount, currency: "PEN" as const };
}

describe("duplicatePosition", () => {
  it.each([
    ["the same facts", {}],
    ["a rent 5% higher", { rent: soles(2100) }],
    ["an area 5% higher", { areaM2: 63 }],
    ["other features", { balcony: true, petsAllowed: false }],
  ])("flags %s, in both orders", (_, change) => {
    expect(duplicatePosition([listing()], listing(change))).toBe(0);
    expect(duplicatePosition([listing(change)], listing())).toBe(0);
  });

  it.each<[string, Partial<Facts>]>([
    ["a rent over 5% apart", { rent: soles(2101) }],
    ["an area over 5% apart", { areaM2: 63.1 }],
    ["another district", { district: "Miraflores" }],
    ["other bedrooms", { bedrooms: 3 }],
    ["another currency", { rent: { amount: 2000, currency: "USD" } }],
  ])("does not flag %s", (_, change) => {
    expect(duplicatePosition([listing()], listing(change))).toBeUndefined();
  });

  it.each<[string, Partial<Facts>]>([
    ["district", { district: null }],
    ["bedrooms", { bedrooms: null }],
    ["area", { areaM2: null }],
    ["rent", { rent: null }],
    ["rent currency", { rent: { amount: 2000, currency: null } }],
  ])("never flags listings without the %s", (_, change) => {
    const incomplete = listing(change);

    expect(duplicatePosition([incomplete], listing())).toBeUndefined();
    expect(duplicatePosition([listing()], incomplete)).toBeUndefined();
    expect(duplicatePosition([incomplete], incomplete)).toBeUndefined();
  });

  it.each<[string, Partial<Facts>, Partial<Facts>]>([
    ["two rooms", { homeKind: "private_room" }, { homeKind: "private_room" }],
    [
      "a room and a whole home",
      { homeKind: "shared_unclear" },
      { homeKind: "whole_home" },
    ],
    ["a room and a home of no stated kind", { homeKind: "shared_room" }, {}],
  ])("never flags %s", (_, first, second) => {
    expect(
      duplicatePosition([listing(first)], listing(second)),
    ).toBeUndefined();
    expect(
      duplicatePosition([listing(second)], listing(first)),
    ).toBeUndefined();
  });

  it("gives the position of the first match", () => {
    const listings = [listing({ bedrooms: 1 }), listing(), listing()];

    expect(duplicatePosition(listings, listing())).toBe(1);
  });
});

describe("mergeListings", () => {
  it("keeps what was saved and fills only what it lacked", () => {
    const added = listing({ rent: soles(2100), maintenance: soles(200) });
    added.source.url = "https://portal.example/2";

    expect(mergeListings(listing(), added)).toEqual({
      facts: { ...facts, maintenance: soles(200) },
      providedByRenter: [],
      source: added.source,
    });
  });

  it("keeps the saved link and leaves unknown what neither states", () => {
    const saved = listing();
    saved.source.url = "https://portal.example/1";
    const added = listing();
    added.source.url = "https://portal.example/2";

    const merged = mergeListings(saved, added);

    expect(merged.source.url).toBe("https://portal.example/1");
    expect(merged.facts.maintenance).toBeNull();
  });

  it("never replaces a saved value with a blank one", () => {
    const saved = listing({ maintenance: soles(200) });
    const added = listing();
    added.providedByRenter = ["maintenance"];

    const merged = mergeListings(saved, added);

    expect(merged.facts.maintenance).toEqual(soles(200));
    expect(merged.providedByRenter).toEqual([]);
  });

  it("keeps blank what the renter cleared on the saved one", () => {
    const saved = listing();
    saved.providedByRenter = ["maintenance"];

    const merged = mergeListings(saved, listing({ maintenance: soles(200) }));

    expect(merged.facts.maintenance).toBeNull();
    expect(merged.providedByRenter).toEqual(["maintenance"]);
  });

  it("fills a feature it lacked and keeps a stated no", () => {
    const saved = listing({ petsAllowed: false });
    const added = listing({ petsAllowed: true, parking: true });

    expect(mergeListings(saved, added).facts).toMatchObject({
      petsAllowed: false,
      parking: true,
      balcony: null,
    });
  });

  it("prefers what the renter provided over what was read", () => {
    const added = listing({ rent: soles(2100), areaM2: 62 });
    added.providedByRenter = ["rent"];
    const saved = listing({ maintenance: soles(100) });
    saved.providedByRenter = ["maintenance"];

    const merged = mergeListings(saved, added);

    expect(merged.facts).toEqual({
      ...facts,
      rent: soles(2100),
      maintenance: soles(100),
    });
    expect(merged.providedByRenter).toEqual(["rent", "maintenance"]);
  });
});
