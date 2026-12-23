import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Facts, Listing } from "@/modules/listings/schema";
import type { Needs } from "@/modules/needs/schema";
import { Comparison } from "./comparison";

const needs: Needs = {
  budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
  bedrooms: { min: 2, priority: "must" },
  parking: { priority: "must" },
};
const districts = [{ slug: "lince", name: "Lince" }];
const rate = { date: "2026-12-21", solesPerDollar: 3.481 };

function home(facts: Partial<Facts> = {}, url: string | null = null): Listing {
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
    source: { kind: "pasted", permission: "none", url },
  };
}

function open(listings: Listing[], stored: Needs = needs) {
  window.localStorage.setItem("encaja:needs:v1", JSON.stringify(stored));
  window.localStorage.setItem("encaja:listings:v1", JSON.stringify(listings));
  render(<Comparison districts={districts} rate={rate} />);
}

function compare(count = screen.getAllByRole("checkbox").length) {
  screen
    .getAllByRole("checkbox")
    .slice(0, count)
    .forEach((box) => fireEvent.click(box));
  fireEvent.click(screen.getByRole("button", { name: "Comparar" }));
}

function valuesUnder(header: HTMLElement) {
  const cells = header.closest("tr")?.nextElementSibling?.children ?? [];
  return Array.from(cells, (cell) => cell.textContent);
}

function rows() {
  return screen
    .getAllByRole("rowheader")
    .map((header) => [header.textContent, ...valuesUnder(header)]);
}

describe("Comparison", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.scrollTo = vi.fn();
  });

  it("aligns broken and unconfirmed must-haves, cost, then differences", () => {
    open([home(), home({ bedrooms: 1, maintenance: null, areaM2: null })]);
    compare();

    expect(rows()).toEqual([
      ["Dormitorios (obligatorio)", "1No cumple", "2"],
      ["Costo al mes (obligatorio)", "S/ 2,000 (incompleto)", "S/ 2,000"],
      ["Estacionamiento (obligatorio)", "no indicado", "no indicado"],
      ["Mantenimiento", "no indicado", "incluido"],
      ["Área", "no indicado", "60 m²"],
    ]);
  });

  it("keeps rows where every home is the same behind ver iguales", () => {
    open([home(), home()]);
    compare();
    const labels = () => rows().map(([label]) => label);

    expect(labels()).toEqual(["Estacionamiento (obligatorio)", "Costo al mes"]);
    fireEvent.click(screen.getByRole("button", { name: "Ver iguales" }));
    expect(labels()).toEqual([
      "Estacionamiento (obligatorio)",
      "Costo al mes",
      "Distrito",
      "Mantenimiento",
      "Dormitorios",
      "Área",
    ]);
  });

  it("leaves out a rent that only repeats the monthly cost", () => {
    open([home(), home({ rent: { amount: 2400, currency: "PEN" } })]);
    compare();

    expect(rows().map(([label]) => label)).not.toContain("Alquiler");
  });

  it("compares a home the shortlist leaves out and links its source", () => {
    const url = "https://example.com/aviso";
    open([home(), home({ district: "Ate" }, url)]);
    compare();

    expect(rows()).toContainEqual([
      "Distrito (obligatorio)",
      "No cumple",
      "Cumple",
    ]);
    expect(
      screen.getByRole("link", { name: "Ver aviso original" }),
    ).toHaveProperty("href", url);
  });

  it("shows the original price of a converted cost and the rate", () => {
    const rent = { amount: 500, currency: "USD" } as const;
    open([home({ rent }), home({ rent })]);
    compare();

    expect(rows()).toContainEqual(["Alquiler", "US$ 500", "US$ 500"]);
    expect(screen.getByText(/BCRP/)).toBeTruthy();
  });

  it.each([
    ["one listing", 1, 1],
    ["six listings", 6, 6],
  ])("explains the limit when I compare %s", (_, saved, picked) => {
    open(Array.from({ length: saved }, () => home()));
    compare(picked);

    expect(screen.getByRole("alert").textContent).toBe(
      "Elige de 2 a 5 avisos.",
    );
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("compares the account's listings instead of the browser's", () => {
    window.localStorage.setItem("encaja:listings:v1", JSON.stringify([home()]));
    render(
      <Comparison
        account={{
          needs: { status: "saved", needs },
          listings: [
            { id: "a", ...home() },
            { id: "b", ...home({ district: "Ate" }) },
          ],
        }}
        districts={districts}
        rate={rate}
      />,
    );
    compare();

    expect(
      screen.getAllByRole("columnheader").map((cell) => cell.textContent),
    ).toEqual(["Ate", "Lince"]);
  });
});
