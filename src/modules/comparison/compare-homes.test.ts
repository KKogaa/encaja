import { describe, expect, it } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Needs } from "@/modules/needs/schema";
import type { SharedHome } from "@/modules/shortlist/schema";
import { isSharedHome } from "@/modules/shortlist/shared-home";
import {
  compareHomes,
  comparisonRequest,
  idsIn,
  sharedInOptions,
} from "./compare-homes";

const needs: Needs = {
  budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};
const districts = [{ slug: "lince", name: "Lince" }];

function shared(id: string, rent: number): SharedHome {
  return {
    id,
    facts: {
      ...nothingStated,
      rent: { amount: rent, currency: "PEN" },
      maintenance: "included",
      district: "Lince",
    },
    source: { url: null },
    sharedBy: "Inmobiliaria de Prueba",
  };
}

describe("comparisonRequest", () => {
  it("keeps own ids in the exact format already stored", () => {
    expect(comparisonRequest(["cm2", "cm1"])).toBe("cm1,cm2");
  });

  it("encodes codes with commas so different sets never collide", () => {
    const first = ["test-agency/a,b", "test-agency/c"];
    const second = ["test-agency/a", "test-agency/b,c"];

    expect(comparisonRequest(first)).not.toBe(comparisonRequest(second));
    expect(idsIn(comparisonRequest(first)).toSorted()).toEqual(
      first.toSorted(),
    );
    expect(idsIn(comparisonRequest(second)).toSorted()).toEqual(
      second.toSorted(),
    );
  });

  it("returns an empty list for an empty request", () => {
    expect(idsIn("")).toEqual([]);
  });
});

describe("isSharedHome", () => {
  it("detects shared ids by slash", () => {
    expect(isSharedHome("extracto/A")).toBe(true);
    expect(isSharedHome("test-agency/a,b")).toBe(true);
    expect(isSharedHome("cm123abc")).toBe(false);
  });
});

describe("compareHomes", () => {
  it("keeps homes in the exact order of ids", () => {
    const listings = [shared("extracto/A", 1800), shared("extracto/B", 2200)];

    const result = compareHomes({ needs, listings, districts, rate: null }, [
      "extracto/B",
      "extracto/A",
    ]);

    expect(result.homes.map(({ listing }) => listing.id)).toEqual([
      "extracto/B",
      "extracto/A",
    ]);
  });
});

describe("sharedInOptions", () => {
  it("returns only shared homes that make the ranked options", () => {
    const listings = [
      shared("extracto/cheap", 1500),
      shared("extracto/too-expensive", 5000),
    ];

    expect(
      sharedInOptions({ needs, listings, districts, rate: null }).map(
        ({ id }) => id,
      ),
    ).toEqual(["extracto/cheap"]);
  });
});
