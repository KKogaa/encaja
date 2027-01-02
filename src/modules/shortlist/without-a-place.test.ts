import { describe, expect, it } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Facts } from "@/modules/listings/schema";
import type { Needs, PurchaseNeeds } from "@/modules/needs/schema";
import { rankReasons } from "./rank-reason";
import { rankListings, selectSharedHomes } from "./rank-listings";
import { requestFor } from "./request-for";
import type { SharedHome } from "./schema";

const districts = [
  { slug: "lince", name: "Lince" },
  { slug: "san-isidro", name: "San Isidro" },
];

const needs: Needs = {
  budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
  districts: { slugs: ["san-isidro"], priority: "must" },
  bedrooms: { min: 2, priority: "nice" },
  parking: { priority: "must" },
};

function home(
  name: string,
  rent: number,
  facts: Partial<Facts> = {},
): SharedHome {
  return {
    id: `test-agency/${name}`,
    facts: {
      ...nothingStated,
      rent: { amount: rent, currency: "PEN" },
      maintenance: "included",
      district: "San Isidro",
      bedrooms: 2,
      parking: true,
      ...facts,
    },
    source: { url: null },
    sharedBy: "Inmobiliaria de Prueba",
    coordinates: { latitude: -12.09, longitude: -77.03, approximate: false },
  };
}

const homes = [
  home("dear", 2400),
  home("cheap", 1900),
  home("small", 1500, { bedrooms: 1 }),
  home("parking-unknown", 1200, { parking: null }),
  home("maintenance-unknown", 1800, { maintenance: null }),
  home("over-budget", 2600),
  home("other-district", 1000, { district: "Lince" }),
  home("no-district", 1000, { district: null }),
  home("no-parking", 1000, { parking: false }),
];

const search = { needs, districts, rate: null };

describe("a search without a place", () => {
  it("keeps its homes, their order and their text", () => {
    const { result } = rankListings({ ...search, listings: homes });
    const matches = result.status === "ranked" ? result.matches : [];
    const reasons = rankReasons(matches);

    expect(
      matches.map(({ listing, explanation }, position) => ({
        id: listing.id,
        reason: reasons[position],
        claims: [
          ...explanation.unknowns,
          ...explanation.tradeoffs,
          ...explanation.reasons,
        ].map(({ text }) => text),
      })),
    ).toEqual([
      {
        id: "test-agency/cheap",
        reason:
          "Cumple todo lo que pediste y es el más barato de los que lo cumplen.",
        claims: [
          "Cuesta S/ 600 menos que tu máximo",
          "Está en el distrito que pediste",
          "Tiene 2 dormitorios (pediste 2 o más)",
          "Tiene estacionamiento",
        ],
      },
      {
        id: "test-agency/dear",
        reason: "Cumple todo lo que pediste. Cuesta S/ 500 más que el 1.º.",
        claims: [
          "Cuesta S/ 100 menos que tu máximo",
          "Está en el distrito que pediste",
          "Tiene 2 dormitorios (pediste 2 o más)",
          "Tiene estacionamiento",
        ],
      },
      {
        id: "test-agency/maintenance-unknown",
        reason:
          "Falta confirmar cuánto cuesta al mes (mantenimiento no indicado).",
        claims: [
          "Presupuesto (obligatorio): mantenimiento no indicado",
          "Está en el distrito que pediste",
          "Tiene 2 dormitorios (pediste 2 o más)",
          "Tiene estacionamiento",
        ],
      },
      {
        id: "test-agency/small",
        reason:
          "Cumple lo obligatorio, pero tiene menos dormitorios de los que pediste.",
        claims: [
          "Tiene 1 dormitorio (pediste 2 o más)",
          "Cuesta S/ 1,000 menos que tu máximo",
          "Está en el distrito que pediste",
          "Tiene estacionamiento",
        ],
      },
      {
        id: "test-agency/parking-unknown",
        reason: "Va al final: falta confirmar si tiene estacionamiento.",
        claims: [
          "Estacionamiento (obligatorio): no indicado",
          "Cuesta S/ 1,300 menos que tu máximo",
          "Está en el distrito que pediste",
          "Tiene 2 dormitorios (pediste 2 o más)",
        ],
      },
    ]);
  });

  it("counts the homes left out by the same needs", () => {
    expect(
      selectSharedHomes({ ...search, listings: homes }).leftOut,
    ).toStrictEqual({
      converts: false,
      excluded: {
        budget: 1,
        districts: 2,
        bedrooms: 0,
        areaM2: 0,
        balcony: 0,
        parking: 1,
        petsAllowed: 0,
        furnished: 0,
        fridge: 0,
        washingMachine: 0,
      },
      total: 4,
    });
  });

  it("keeps the request a renter already paid", () => {
    const purchase: PurchaseNeeds = {
      operation: "buy",
      budget: { maxTotal: 200000, currency: "USD", priority: "must" },
      districts: { slugs: ["san-isidro", "lince"], priority: "nice" },
      areaM2: { min: 60, priority: "must" },
    };

    expect([requestFor(needs), requestFor(purchase)]).toEqual([
      "dc94fde7533a7643c0abc2036542e90fdcc5a53446823c174efdd7d3f4c74330",
      "1dc15431ecfb5ce48235b18abdc6ee5953db9d9abdfe0df40f224dc98798b8df",
    ]);
  });
});
