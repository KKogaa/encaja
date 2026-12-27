import { describe, expect, it } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Listing } from "@/modules/listings/schema";
import type { Answer } from "@/modules/needs/reading";
import type { Needs } from "@/modules/needs/schema";
import { toReading } from "@/modules/needs/to-reading";
import { rankListings } from "@/modules/shortlist/rank-listings";
import { districtFinder, officialNamer } from "./find-district";

const covered = [
  { slug: "ate", name: "Ate" },
  { slug: "brena", name: "Breña" },
  { slug: "lima", name: "Lima" },
  { slug: "lurigancho", name: "Lurigancho" },
  { slug: "magdalena-del-mar", name: "Magdalena del Mar" },
  { slug: "pachacamac", name: "Pachacámac" },
  { slug: "san-borja", name: "San Borja" },
  { slug: "san-juan-de-lurigancho", name: "San Juan de Lurigancho" },
  { slug: "santa-maria-del-mar", name: "Santa María del Mar" },
  { slug: "santiago-de-surco", name: "Santiago de Surco" },
  { slug: "villa-el-salvador", name: "Villa El Salvador" },
];

function home(district: string): Listing {
  return {
    facts: {
      ...nothingStated,
      rent: { amount: 2000, currency: "PEN" },
      maintenance: "included",
      areaM2: 60,
      bedrooms: 2,
      district,
    },
    providedByRenter: [],
    source: { kind: "pasted", permission: "none", url: null },
  };
}

function answer(names: string[]): Answer {
  return {
    question: null,
    operation: null,
    homeKind: null,
    budget: {
      maxMonthly: 3000,
      currency: "PEN",
      priority: "must",
      period: null,
    },
    districts: { names, priority: "must" },
    bedrooms: null,
    areaM2: null,
    balcony: null,
    parking: null,
    petsAllowed: null,
    furnished: null,
    fridge: null,
    washingMachine: null,
    otherRequirements: [],
  };
}

describe("districtFinder", () => {
  const findDistrict = districtFinder(covered);
  const officialName = officialNamer(covered);

  it.each([
    ["Magdalena", "magdalena-del-mar", "Magdalena del Mar"],
    ["Magdalena del Mar", "magdalena-del-mar", "Magdalena del Mar"],
    ["Surco", "santiago-de-surco", "Santiago de Surco"],
    ["Santiago de Surco", "santiago-de-surco", "Santiago de Surco"],
    ["Lima", "lima", "Lima"],
    ["Lima Cercado", "lima", "Lima"],
    ["Cercado de Lima", "lima", "Lima"],
    ["Ate", "ate", "Ate"],
    ["Ate Vitarte", "ate", "Ate"],
    ["Lurigancho", "lurigancho", "Lurigancho"],
    ["Lurigancho-Chosica", "lurigancho", "Lurigancho"],
    ["Lurigancho Chosica", "lurigancho", "Lurigancho"],
    ["Chosica Lurigancho", "lurigancho", "Lurigancho"],
    ["Chosica (Lurigancho)", "lurigancho", "Lurigancho"],
    ["Pachacamac", "pachacamac", "Pachacámac"],
    ["Villa el Salvador", "villa-el-salvador", "Villa El Salvador"],
    ["Santa Maria Del Mar", "santa-maria-del-mar", "Santa María del Mar"],
    ["breña", "brena", "Breña"],
    [
      "San Juan de Lurigancho",
      "san-juan-de-lurigancho",
      "San Juan de Lurigancho",
    ],
  ])("matches %s to %s (%s)", (variant, slug, name) => {
    expect(findDistrict(variant)).toEqual({ slug, name });
    expect(officialName(variant)).toBe(name);
  });

  it("keeps San Juan de Lurigancho distinct from Lurigancho", () => {
    expect(findDistrict("San Juan de Lurigancho")?.slug).not.toBe(
      findDistrict("Lurigancho")?.slug,
    );
    expect(findDistrict("Lurigancho-Chosica")?.slug).toBe("lurigancho");
  });

  it("ignores accents, case, and repeated spaces", () => {
    expect(findDistrict("  cercado   de  líma ")).toEqual({
      slug: "lima",
      name: "Lima",
    });
  });

  it("leaves places outside Lima uncovered", () => {
    expect(findDistrict("Callao")).toBeUndefined();
    expect(officialName("Callao")).toBe("Callao");
  });
});

describe("San Borja and variants through reading and ranking", () => {
  it("reads San Borja as covered, ranks a San Borja home, and leaves Callao uncovered", () => {
    const reading = toReading(answer(["San Borja", "Callao"]), covered);

    expect(reading.draft.districts).toEqual({
      slugs: ["san-borja"],
      priority: "must",
    });
    expect(reading.uncovered).toEqual(["Callao"]);

    const ranked = rankListings({
      needs: reading.draft as Needs,
      listings: [home("San Borja"), home("Ate")],
      districts: covered,
      rate: null,
    });

    expect(ranked.result.status).toBe("ranked");
    if (ranked.result.status !== "ranked") return;
    expect(ranked.result.matches.map((m) => m.listing.facts.district)).toEqual([
      "San Borja",
    ]);
  });

  it.each([
    ["Surco", "Santiago de Surco"],
    ["Magdalena", "Magdalena del Mar"],
    ["Lima Cercado", "Lima"],
    ["Ate Vitarte", "Ate"],
    ["Lurigancho-Chosica", "Chosica Lurigancho"],
    ["Lurigancho", "Chosica (Lurigancho)"],
  ])(
    "matches %s in needs with %s in a home during ranking",
    (asked, listed) => {
      const reading = toReading(answer([asked]), covered);
      expect(reading.uncovered).toEqual([]);

      const ranked = rankListings({
        needs: reading.draft as Needs,
        listings: [home(listed)],
        districts: covered,
        rate: null,
      });

      expect(ranked.result.status).toBe("ranked");
    },
  );
});
