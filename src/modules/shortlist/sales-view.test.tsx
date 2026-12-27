import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { matchProjects } from "./project-matches";
import { rankSales } from "./rank-sales";
import { rateText } from "./result-text";
import { SalesHere } from "./sales-view";

const needs = {
  operation: "buy" as const,
  budget: {
    maxTotal: 150000,
    currency: "USD" as const,
    priority: "must" as const,
  },
  districts: { slugs: ["lince"], priority: "must" as const },
};

const saleFacts = {
  propertyType: "apartment" as const,
  salePrice: { amount: 145000, currency: "USD" as const },
  maintenance: null,
  areaM2: 85,
  builtAreaM2: 80,
  ageYears: 5,
  saleCondition: "resale" as const,
  bedrooms: 3,
  district: "Lince",
  balcony: true,
  parking: true,
  petsAllowed: true,
  furnished: false,
  address: null,
};

const list = matchProjects({
  needs,
  projects: [
    {
      id: "extracto-projects/projects.invalid:1",
      url: null,
      sharedBy: "Proyectos inventados",
      lastSeenAt: new Date(),
      facts: {
        priceFrom: { amount: 128000, currency: "USD" },
        areaM2: null,
        bedrooms: null,
        district: "Lince",
        stage: null,
      },
    },
  ],
  districts: [{ slug: "lince", name: "Lince" }],
  rate: null,
});

describe("homes for sale with new projects", () => {
  it("still shows the homes when the projects can't be read", async () => {
    render(
      <SalesHere
        needs={needs}
        selectSales={async () => ({
          salesUnavailable: false,
          sales: { rate: "not_needed", result: { status: "no_listings" } },
        })}
        selectProjects={async () => ({ status: "unavailable" })}
      />,
    );
    expect(await screen.findByText("Aún no tenemos avisos en venta."));
    expect(await screen.findByRole("heading", { name: "Proyectos nuevos" }));
    expect(screen.getByRole("alert").textContent).toBe(
      "No pudimos cargarlos. Vuelve a intentarlo más tarde.",
    );
  });

  it("says once that the list is not the whole market", async () => {
    const sales = rankSales({
      needs,
      listings: [
        {
          id: "invented/1",
          facts: saleFacts,
          source: { url: null },
          sharedBy: "Fuente inventada",
          lastSeenAt: new Date(),
        },
      ],
      districts: [{ slug: "lince", name: "Lince" }],
      rate: null,
    });
    render(
      <SalesHere
        needs={needs}
        selectSales={async () => ({ salesUnavailable: false, sales })}
      />,
    );
    expect(await screen.findByRole("heading", { name: "Depa en Lince" }));
    expect(
      screen.getAllByText(/no incluye toda la oferta del mercado/),
    ).toHaveLength(1);
  });

  it("says the exchange rate once", async () => {
    const rate = { date: "2026-12-21", solesPerDollar: 3.5 };
    render(
      <SalesHere
        needs={needs}
        selectSales={async () => ({
          salesUnavailable: false,
          sales: { rate, result: { status: "no_listings" } },
        })}
        selectProjects={async () => ({
          status: "read",
          rate,
          matches: list.matches,
        })}
      />,
    );
    expect(await screen.findByRole("heading", { name: "Proyectos nuevos" }));
    expect(screen.getAllByText(rateText(rate) ?? "")).toHaveLength(1);
  });
});
