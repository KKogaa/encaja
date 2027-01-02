import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Facts, Listing } from "@/modules/listings/schema";
import type { Needs } from "@/modules/needs/schema";
import { LoadingHomes } from "./loading-homes";
import type { Explanation, Importance } from "./schema";
import { rankListings } from "./rank-listings";
import { Shortlist } from "./shortlist";

const needs: Needs = {
  budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};
const districts = [{ slug: "lince", name: "Lince" }];
const rate = { date: "2026-12-21", solesPerDollar: 3.481 };
const explain = vi.fn<(explanations: Explanation[]) => Promise<Importance[]>>();

function home(facts: Partial<Facts> = {}): Listing {
  return {
    facts: {
      ...nothingStated,
      homeKind: "whole_home",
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
  render(
    <Shortlist
      districts={districts}
      rate={exchangeRate}
      explain={explain}
      adjuster={{ read: vi.fn(), maxTextLength: 600, stepShare: 0.1 }}
    />,
  );
}

function homes() {
  return screen.getAllByRole("heading", { level: 2 }).map((heading) => {
    const item = heading.closest("li");
    if (!item) throw new Error("A home is not in the list");
    return within(item);
  });
}

function openDetails(home: ReturnType<typeof homes>[number] | undefined) {
  const summary = home?.getByText("Ver detalles");
  if (!summary) throw new Error("There is no home to open");
  fireEvent.click(summary);
  const details = summary.closest("details");
  if (!details?.open) throw new Error("The details did not open");
  return within(details);
}

function mainReasons() {
  return homes().map(
    (home) => home.getAllByText(/^(Cuesta|Está|Tiene)/)[0]?.textContent,
  );
}

function facts() {
  return screen
    .getAllByRole("term")
    .filter((term) => !term.closest("details"))
    .map((term) => `${term.textContent}: ${term.nextSibling?.textContent}`);
}

describe("Shortlist", () => {
  beforeEach(() => {
    window.localStorage.clear();
    explain.mockReset();
    explain.mockResolvedValue([]);
  });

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

  it("shows five homes and the rest on request, up to 20", () => {
    const listings = Array.from({ length: 22 }, (_, n) =>
      home({
        homeKind: "private_room",
        rent: { amount: 700 + n, currency: "PEN" },
      }),
    );
    keep({ needs: { ...needs, homeKind: "room" }, listings });
    open();

    expect(homes()).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: "Ver 15 más" }));

    expect(homes()).toHaveLength(20);
    expect(facts().at(-1)).toBe("Costo al mes: S/ 719");
    expect(screen.queryByText("No usa créditos.")).toBeNull();
  });

  it("numbers the homes in ranking order", () => {
    const cheaper = { amount: 1800, currency: "PEN" } as const;
    keep({ needs, listings: [home(), home({ rent: cheaper })] });
    open();

    expect(
      homes().map(
        (home) => home.getByText(/^\d$/, { selector: "span" }).textContent,
      ),
    ).toEqual(["1", "2"]);
  });

  it("announces the wait in place of the homes", () => {
    render(<LoadingHomes />);

    expect(screen.getByRole("status").textContent).toBe(
      "Buscando los que mejor encajan…",
    );
    expect(screen.queryAllByRole("heading")).toEqual([]);
  });

  it("ranks the account's data instead of the browser's", () => {
    keep({ needs, listings: [home()] });
    const rent = { amount: 2500, currency: "PEN" } as const;
    render(
      <Shortlist
        account={{
          needs: { status: "saved", needs },
          saveNeeds: vi.fn(),
          hasOwnListings: true,
          extractoUnavailable: false,
          shortlist: rankListings({
            needs,
            listings: [{ id: "one", ...home({ rent }) }],
            districts,
            rate,
          }),
          credits: {
            balance: 0,
            freeRefinements: 3,
            refinementsPerCredit: 3,
            paid: [],
          },
          open: vi.fn(),
          visits: {},
          saveVisit: vi.fn(),
        }}
        districts={districts}
        rate={rate}
        explain={explain}
        adjuster={{ read: vi.fn(), maxTextLength: 600, stepShare: 0.1 }}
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
    ["needs", {}, "/"],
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

  describe("why a home fits", () => {
    const wishes: Needs = {
      ...needs,
      bedrooms: { min: 3, priority: "nice" },
      areaM2: { min: 50, priority: "nice" },
      petsAllowed: { priority: "must" },
    };
    const url = "https://portal.example/12";
    const linked = {
      ...home(),
      source: { ...home().source, url },
    };

    it("shows what to confirm, what you give up, why it fits and the source", async () => {
      keep({ needs: wishes, listings: [linked] });
      open();
      const details = openDetails(homes()[0]);

      expect(
        details.getAllByRole("heading").map(({ textContent }) => textContent),
      ).toEqual([
        "Por confirmar",
        "Lo que cedes",
        "Por qué encaja",
        "Datos del aviso",
      ]);
      expect(
        details.getAllByRole("listitem").map(({ textContent }) => textContent),
      ).toEqual([
        "Mascotas (obligatorio): no indicado",
        "Tiene 2 dormitorios (pediste 3 o más)",
        "Cuesta S/ 1,000 menos que tu máximo",
        "Está en el distrito que pediste",
        "Tiene 60 m² (pediste 50 o más)",
      ]);
      expect(
        details
          .getByRole("link", { name: "Ver aviso original" })
          .getAttribute("href"),
      ).toBe(url);
      await vi.waitFor(() => expect(screen.queryByText("…")).toBeNull());
    });

    it("shows no source link when none was supplied", async () => {
      keep({ needs, listings: [home()] });
      open();

      expect(openDetails(homes()[0]).queryByRole("link")).toBeNull();
      await vi.waitFor(() => expect(screen.queryByText("…")).toBeNull());
    });

    it("leads with the reason the model picks, without reordering homes", async () => {
      const cheaper = { amount: 1800, currency: "PEN" } as const;
      explain.mockResolvedValue([
        { rank: 2, reasons: ["areaM2"], tradeoffs: [] },
        { rank: 1, reasons: ["balcony", "districts"], tradeoffs: [] },
      ]);
      keep({ needs: wishes, listings: [home(), home({ rent: cheaper })] });
      open();

      await vi.waitFor(() =>
        expect(mainReasons()).toEqual([
          "Está en el distrito que pediste",
          "Tiene 60 m² (pediste 50 o más)",
        ]),
      );
      expect(facts()).toEqual([
        "Costo al mes: S/ 1,800",
        "Costo al mes: S/ 2,000",
      ]);
      expect(screen.queryByText(/Tiene balcón/)).toBeNull();
    });

    it("still shows the ranking, facts and reasons when explaining fails", async () => {
      explain.mockRejectedValue(new Error("offline"));
      keep({ needs, listings: [linked] });
      open();

      await vi.waitFor(() =>
        expect(mainReasons()).toEqual(["Cuesta S/ 1,000 menos que tu máximo"]),
      );
      expect(facts()).toEqual(["Costo al mes: S/ 2,000"]);
      const details = openDetails(homes()[0]);
      fireEvent.click(details.getByText("Ver más datos"));
      expect(
        details.getAllByRole("term").map(({ textContent }) => textContent),
      ).toEqual([
        "Alquiler",
        "Mantenimiento",
        "Área",
        "Dormitorios",
        "Balcón, estacionamiento, mascotas, equipamiento",
      ]);
    });
  });
});
