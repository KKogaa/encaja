import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Facts, Listing } from "@/modules/listings/schema";
import type { Needs } from "@/modules/needs/schema";
import { sharedHome } from "./shared-home";
import { Shortlist } from "./shortlist";

const needs: Needs = {
  budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};
const districts = [{ slug: "lince", name: "Lince" }];

function facts(rent: number, other: Partial<Facts> = {}): Facts {
  return {
    ...nothingStated,
    rent: { amount: rent, currency: "PEN" },
    maintenance: "included",
    areaM2: 60,
    bedrooms: 2,
    district: "Lince",
    ...other,
  };
}

function own(rent: number, other?: Partial<Facts>): Listing {
  return {
    facts: facts(rent, other),
    providedByRenter: [],
    source: { kind: "pasted", permission: "none", url: null },
  };
}

function shared(code: string, rent: number, other?: Partial<Facts>) {
  return sharedHome({
    sourceId: "test-agency",
    code,
    facts: facts(rent, other),
    url: null,
    importedAt: new Date("2026-12-20"),
    source: {
      name: "Inmobiliaria de Prueba",
      allows: { photos: false, paidUse: false, assistant: false },
    },
  });
}

function open(listings: Listing[], homes: ReturnType<typeof shared>[]) {
  window.localStorage.setItem("encaja:needs:v1", JSON.stringify(needs));
  window.localStorage.setItem("encaja:listings:v1", JSON.stringify(listings));
  render(
    <Shortlist
      shared={homes}
      districts={districts}
      rate={null}
      explain={async () => []}
      adjuster={{ read: vi.fn(), maxTextLength: 600, stepShare: 0.1 }}
    />,
  );
}

function ranked() {
  return screen.getAllByRole("heading", { level: 2 }).map((heading) => {
    const item = heading.closest("li");
    if (!item) throw new Error("A home is not in the list");
    const home = within(item);
    return {
      cost: home.getAllByRole("definition")[0]?.textContent,
      sharedBy: home.queryByText(/^Compartido por/)?.textContent,
      asksToVisit: home.queryByText("¿Lo visitarías?") !== null,
    };
  });
}

const label = "Compartido por Inmobiliaria de Prueba";

describe("Shortlist with shared listings", () => {
  beforeEach(() => window.localStorage.clear());

  it("ranks shared homes with mine by the same rules and labels them", () => {
    open(
      [own(2000), own(2600)],
      [
        shared("A", 1500),
        shared("B", 2000),
        shared("C", 1000, { district: "Ate" }),
        shared("D", 900, { maintenance: null }),
      ],
    );

    expect(ranked()).toEqual([
      { cost: "S/ 1,500", sharedBy: label, asksToVisit: false },
      { cost: "S/ 2,000", sharedBy: undefined, asksToVisit: true },
      { cost: "S/ 2,000", sharedBy: label, asksToVisit: false },
      { cost: "S/ 2,600", sharedBy: undefined, asksToVisit: true },
      { cost: "S/ 900 (incompleto)", sharedBy: label, asksToVisit: false },
    ]);
  });

  it("still ranks my listings when no shared one fits", () => {
    open(
      [own(2000)],
      [shared("A", 5000), shared("B", 900, { district: "Ate" })],
    );

    expect(ranked()).toEqual([
      { cost: "S/ 2,000", sharedBy: undefined, asksToVisit: true },
    ]);
  });

  it("ranks shared homes for a renter with no listings of their own", () => {
    open([], [shared("A", 1500)]);

    expect(ranked()).toMatchObject([{ sharedBy: label }]);
    expect(
      screen
        .getByRole("link", { name: "Agregar un aviso" })
        .getAttribute("href"),
    ).toBe("/avisos");
    expect(screen.queryByRole("link", { name: "Comparar avisos" })).toBeNull();
    expect(screen.getByLabelText("¿Qué quieres ajustar?")).toBeTruthy();
  });
});
