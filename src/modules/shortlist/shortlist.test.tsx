import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { Facts, Listing } from "@/modules/listings/schema";
import type { Needs } from "@/modules/needs/schema";
import { Shortlist } from "./shortlist";

const needs: Needs = {
  budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};
const districts = [{ slug: "lince", name: "Lince" }];
const rate = { date: "2026-12-21", solesPerDollar: 3.481 };

function home(facts: Partial<Facts> = {}): Listing {
  return {
    facts: {
      rent: { amount: 2000, currency: "PEN" },
      maintenance: "included",
      areaM2: 60,
      bedrooms: 2,
      district: "Lince",
      ...facts,
    },
    providedByRenter: [],
    source: { kind: "pasted", permission: "none", url: null },
  };
}

function keep(stored: { needs?: unknown; listings?: unknown }) {
  if (stored.needs)
    window.localStorage.setItem(
      "encaja:needs:v1",
      JSON.stringify(stored.needs),
    );
  if (stored.listings)
    window.localStorage.setItem(
      "encaja:listings:v1",
      JSON.stringify(stored.listings),
    );
}

function open(exchangeRate: typeof rate | null = rate) {
  render(<Shortlist districts={districts} rate={exchangeRate} />);
}

function facts() {
  return screen
    .getAllByRole("term")
    .map((term) => `${term.textContent}: ${term.nextSibling?.textContent}`);
}

describe("Shortlist", () => {
  beforeEach(() => window.localStorage.clear());

  it("ranks what is saved in this browser", () => {
    const cheaper = { amount: 1800, currency: "PEN" } as const;
    keep({ needs, listings: [home(), home({ rent: cheaper })] });
    open();

    expect(facts()).toEqual([
      "Costo al mes: S/ 1,800",
      "Costo al mes: S/ 2,000",
    ]);
    expect(screen.queryByText(/Por confirmar/)).toBeNull();
    expect(screen.queryByText(/BCRP/)).toBeNull();
  });

  it("ranks the account's data instead of the browser's", () => {
    keep({ needs, listings: [home()] });
    const rent = { amount: 2500, currency: "PEN" } as const;
    render(
      <Shortlist
        account={{
          needs: { status: "saved", needs },
          listings: [{ id: "one", ...home({ rent }) }],
        }}
        districts={districts}
        rate={rate}
      />,
    );

    expect(facts()).toEqual(["Costo al mes: S/ 2,500"]);
  });

  it("shows the original price and the dated rate of a converted cost", () => {
    keep({
      needs,
      listings: [home({ rent: { amount: 800, currency: "USD" } })],
    });
    open();

    expect(facts()).toEqual(["Costo al mes: S/ 2,785", "Alquiler: US$ 800"]);
    expect(screen.getByText(/BCRP/).textContent).toMatch(
      /US\$ 1 = S\/ 3\.481 \(BCRP, 21 dic\.? 2026\)/,
    );
  });

  it("marks a cost without maintenance as incomplete and to confirm", () => {
    keep({ needs, listings: [home({ maintenance: null })] });
    open();

    expect(facts()).toEqual([
      "Costo al mes: S/ 2,000 (incompleto)",
      "Mantenimiento: no indicado",
    ]);
    expect(screen.getByText("Por confirmar: Presupuesto")).toBeTruthy();
  });

  it("says when there is no exchange rate instead of converting", () => {
    keep({
      needs,
      listings: [home({ rent: { amount: 800, currency: "USD" } })],
    });
    open(null);

    expect(screen.getByRole("alert").textContent).toContain(
      "No hay tipo de cambio",
    );
    expect(facts()).toEqual([
      "Costo al mes: sin calcular",
      "Alquiler: US$ 800",
    ]);
  });

  it("names what excluded the most homes and offers to change it", () => {
    keep({
      needs,
      listings: [home({ district: "Surquillo" }), home({ district: "Ate" })],
    });
    open();

    expect(
      within(screen.getByRole("status")).getByText(
        "Lo que más descartó: Distrito (2 de 2).",
      ),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Cambiar mis necesidades" })
        .getAttribute("href"),
    ).toBe("/necesidades");
  });

  it.each([
    ["needs", {}, "/necesidades"],
    ["listings", { needs }, "/avisos"],
  ])("leads to the missing %s", (_missing, stored, href) => {
    keep(stored);
    open();

    expect(screen.getByRole("link").getAttribute("href")).toBe(href);
  });

  it.each([
    ["needs", { needs: { budget: 1 } }, "No pudimos leer tus necesidades."],
    [
      "listings",
      { needs, listings: [{}] },
      "No pudimos leer los avisos de este navegador.",
    ],
  ])("says when the saved %s cannot be read", (_what, stored, message) => {
    keep(stored);
    open();

    expect(screen.getByRole("alert").textContent).toBe(message);
  });
});
