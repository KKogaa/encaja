import { describe, expect, it } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Facts } from "@/modules/listings/schema";
import type { Needs } from "@/modules/needs/schema";
import { findAlternatives } from "./alternatives";
import type { RankedListing } from "./schema";

const districts = [
  { slug: "san-isidro", name: "San Isidro" },
  { slug: "lince", name: "Lince" },
  { slug: "jesus-maria", name: "Jesús María" },
];
const needs: Needs = {
  budget: { maxMonthly: 2000, currency: "PEN", priority: "must" },
  districts: { slugs: ["san-isidro"], priority: "must" },
  homeKind: "room",
};

function home(
  homeKind: Facts["homeKind"],
  district: string | null,
  amount = 1000,
): RankedListing {
  return {
    id: "test-agency/A",
    facts: {
      ...nothingStated,
      homeKind,
      district,
      rent: { amount, currency: "PEN" },
    },
    source: { url: null },
    sharedBy: "Inmobiliaria de Prueba",
  };
}

const listings = [
  home("private_room", "San Isidro"),
  home("private_room", "Lince"),
  home("shared_unclear", "Jesus Maria"),
  home("shared_room", "Jesús María"),
  home("private_room", "Jesús María", 2001),
  home("private_room", "Surquillo"),
  home("private_room", null),
  home("whole_home", "San Isidro"),
  home(null, "San Isidro"),
  home("whole_home", "San Isidro", 2001),
  home("whole_home", "Lince"),
  home("whole_home", null),
];

function alternatives(changes: Partial<Needs> = {}, homes = listings) {
  return findAlternatives({
    needs: { ...needs, ...changes },
    listings: homes,
    districts,
    rate: null,
  });
}

describe("findAlternatives", () => {
  it("counts whole homes here and rooms in the other districts", () => {
    expect(alternatives()).toEqual({
      wholeHomes: 2,
      districts: [
        { slug: "jesus-maria", homes: 2 },
        { slug: "lince", homes: 1 },
      ],
    });
  });

  it("counts both kinds elsewhere when either will do", () => {
    expect(alternatives({ homeKind: "either" })).toEqual({
      wholeHomes: 0,
      districts: [
        { slug: "lince", homes: 2 },
        { slug: "jesus-maria", homes: 2 },
      ],
    });
  });

  it("offers nothing when there is nothing else", () => {
    expect(alternatives({}, [home("private_room", "San Isidro")])).toEqual({
      wholeHomes: 0,
      districts: [],
    });
  });

  it("offers no other district when the district is only a wish", () => {
    const districts: Needs["districts"] = {
      slugs: ["san-isidro"],
      priority: "nice",
    };

    expect(alternatives({ districts })).toEqual({
      wholeHomes: 2,
      districts: [],
    });
  });

  it("does not count the renter's own listings", () => {
    const own: RankedListing = {
      facts: home("whole_home", "San Isidro").facts,
      providedByRenter: [],
      source: { kind: "pasted", permission: "none", url: null },
    };

    expect(alternatives({}, [own])).toMatchObject({ wholeHomes: 0 });
  });

  it("names other districts with homes for a whole-home search", () => {
    expect(alternatives({ homeKind: undefined })).toEqual({
      wholeHomes: 0,
      districts: [{ slug: "lince", homes: 1 }],
    });
  });

  it("reports the lowest whole-home cost over budget when none fit in the district", () => {
    expect(
      alternatives(
        {
          budget: { maxMonthly: 1200, currency: "PEN", priority: "must" },
          districts: { slugs: ["san-isidro"], priority: "nice" },
        },
        [
          home("private_room", "San Isidro", 950),
          home("whole_home", "San Isidro", 2400),
          home("whole_home", "San Isidro", 1900),
          home("whole_home", "Lince", 1500),
        ],
      ),
    ).toEqual({
      wholeHomes: 0,
      wholeHomesFrom: 1900,
      districts: [],
    });
  });

  it("ignores whole homes in other districts when districts are only a wish", () => {
    expect(
      alternatives(
        {
          budget: { maxMonthly: 1200, currency: "PEN", priority: "must" },
          districts: { slugs: ["san-isidro"], priority: "nice" },
        },
        [home("whole_home", "Lince", 1000), home("whole_home", "Lince", 1500)],
      ),
    ).toEqual({
      wholeHomes: 0,
      districts: [],
    });
  });
});
