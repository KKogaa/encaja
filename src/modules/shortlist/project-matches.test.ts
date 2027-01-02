import { describe, expect, it } from "vitest";
import type { ProjectFacts } from "@/modules/extracto-homes/projects-schema";
import type { PurchaseNeeds } from "@/modules/needs/schema";
import { matchProjects, type ProjectHome } from "./project-matches";

const districts = [
  { slug: "lince", name: "Lince" },
  { slug: "jesus-maria", name: "Jesús María" },
  { slug: "surquillo", name: "Surquillo" },
];
const now = new Date("2026-10-02T12:00:00Z");
const rate = { date: "2026-10-01", solesPerDollar: 3.5 };

const needs: PurchaseNeeds = {
  operation: "buy",
  budget: { maxTotal: 150000, currency: "USD", priority: "must" },
  districts: { slugs: ["lince", "jesus-maria"], priority: "must" },
  bedrooms: { min: 2, priority: "must" },
};

function project(id: string, facts: Partial<ProjectFacts> = {}): ProjectHome {
  return {
    id,
    url: null,
    sharedBy: "Proyectos inventados",
    lastSeenAt: now,
    facts: {
      priceFrom: { amount: 128000, currency: "USD" },
      areaM2: { min: 48, max: 96 },
      bedrooms: { min: 1, max: 3 },
      district: "Jesús María",
      stage: "construction",
      ...facts,
    },
  };
}

function match(projects: ProjectHome[], asked = needs) {
  return matchProjects({
    needs: asked,
    projects,
    districts,
    rate,
    now,
  }).matches;
}

function first(projects: ProjectHome[]) {
  const [found] = match(projects);
  if (!found) throw new Error("no project matched");
  return found;
}

describe("matchProjects", () => {
  it("never claims a fit when larger units may pass the maximum", () => {
    const found = first([project("a")]);
    expect(found.fit).toBe(
      "El precio más bajo entra en tu máximo de US$ 150,000. Las unidades más grandes pueden pasarlo.",
    );
    expect(found.questions[0]).toMatchObject({
      label: "Precio de una unidad de 2 dormitorios",
      must: true,
    });
  });

  it("asks to confirm the unit when the project has one size", () => {
    const found = first([
      project("a", {
        areaM2: { min: 62, max: 62 },
        bedrooms: { min: 2, max: 2 },
      }),
    ]);
    expect(found.fit).toContain("Confirma el de la unidad que te interese.");
    expect(found.questions.map(({ key }) => key)).toEqual(["parking"]);
  });

  it("calls a studio a monoambiente", () => {
    const [found] = match([project("a", { bedrooms: { min: 0, max: 2 } })]);
    expect(found?.known).toContain(
      "Tiene unidades de monoambiente a 2 dormitorios. Buscas 2 o más.",
    );
  });

  it("leaves out a project that is known to break a must-have", () => {
    expect(
      match([
        project("dear", { priceFrom: { amount: 150001, currency: "USD" } }),
        project("far", { district: "Surquillo" }),
        project("nowhere", { district: null }),
        project("small", { bedrooms: { min: 1, max: 1 } }),
      ]),
    ).toEqual([]);
  });

  it("asks whether it is near the place, which it never claims", () => {
    const near = {
      place: "parque-inventado",
      name: "el Parque Inventado",
      maxMeters: 1_000,
      priority: "must",
    } as const;
    const [found] = match([project("a")], { ...needs, near });

    expect(found?.questions).toContainEqual({
      key: "near",
      label: "Cercanía",
      text: "¿Queda cerca del Parque Inventado?",
      must: true,
    });
  });

  it("lists none for a place without a district", () => {
    const { budget, operation } = needs;
    const near = {
      place: "parque-inventado",
      name: "el Parque Inventado",
      maxMeters: 1_000,
      priority: "nice",
    } as const;

    expect(match([project("a")], { operation, budget, near })).toEqual([]);
  });

  it("keeps a project whose facts are unknown, and says so", () => {
    const found = first([
      project("a", { priceFrom: null, bedrooms: null, areaM2: null }),
    ]);
    expect(found.priceFrom).toBeNull();
    expect(found.fit).toBe("No sabemos si entra en tu máximo de US$ 150,000.");
  });

  it("converts the from price and lists the cheapest first", () => {
    const list = matchProjects({
      needs,
      projects: [
        project("dollars"),
        project("soles", { priceFrom: { amount: 350000, currency: "PEN" } }),
      ],
      districts,
      rate,
      now,
    });
    expect(list.matches.map((found) => found.project.id)).toEqual([
      "soles",
      "dollars",
    ]);
    expect(list.matches[0]?.priceFrom).toEqual({
      amount: 100000,
      currency: "USD",
    });
    expect(list.rate).toBe(rate);
  });
});
