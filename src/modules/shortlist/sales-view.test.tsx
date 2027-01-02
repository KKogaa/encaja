import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { matchProjects } from "./project-matches";
import { rankSales } from "./rank-sales";
import { rateText } from "./result-text";
import { AccountSales, SalesHere } from "./sales-view";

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

const saleTitle = "Depa de 3\u00a0dormitorios, 85\u00a0m² totales";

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

  it("shows the rest of a paid list without opening it again", () => {
    const sales = rankSales({
      needs,
      listings: Array.from({ length: 6 }, (_, n) => ({
        id: `invented/${n}`,
        facts: saleFacts,
        source: { url: null },
        sharedBy: "Fuente inventada",
        lastSeenAt: new Date(),
      })),
      districts: [{ slug: "lince", name: "Lince" }],
      rate: null,
      limit: 20,
    });
    const open = vi.fn();
    render(
      <AccountSales
        needs={needs}
        sales={sales}
        unavailable={false}
        credits={{
          balance: 0,
          freeRefinements: 0,
          refinementsPerCredit: 3,
          paid: [],
        }}
        open={open}
      />,
    );

    expect(screen.getByText("No usa créditos.")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Ver 1 más" }));

    expect(screen.getAllByRole("heading", { name: saleTitle })).toHaveLength(6);
    expect(open).not.toHaveBeenCalled();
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
    expect(await screen.findByRole("heading", { name: saleTitle }));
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
