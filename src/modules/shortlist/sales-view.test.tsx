import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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
});
