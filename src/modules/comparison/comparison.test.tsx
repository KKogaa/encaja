import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Facts, Listing } from "@/modules/listings/schema";
import type { Needs } from "@/modules/needs/schema";
import { compareHomes } from "./compare-homes";
import { Comparison, ComparisonSkeleton, type Account } from "./comparison";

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
      ...nothingStated,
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

  it("says whether each home meets a feature I need", () => {
    open([
      home(),
      home({ parking: false }),
      home({ parking: true, balcony: true }),
    ]);
    compare();

    const parking = rows().find(([label]) => label?.startsWith("Estac"));
    expect(parking?.slice(1).toSorted()).toEqual([
      "Cumple",
      "No cumple",
      "no indicado",
    ]);
    expect(rows().map(([label]) => label)).not.toContain("Balcón");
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

  it("puts a tile over each home's district", () => {
    open([home(), home()]);
    compare();

    for (const header of screen.getAllByRole("columnheader"))
      expect(header.querySelector("svg[aria-hidden]")).toBeTruthy();
  });

  it("breaks (incompleto) with a soft hyphen when 4 homes share the width", () => {
    open(Array.from({ length: 4 }, () => home({ maintenance: null })));
    compare();

    expect(screen.getAllByText("(incom\u00adpleto)")).toHaveLength(4);
  });

  it("keeps an amount on the same line as its currency", () => {
    open([
      home(),
      home({ rent: { amount: 2400, currency: "PEN" }, maintenance: null }),
    ]);
    compare();

    const rent = screen.getByRole("rowheader", { name: "Alquiler" });
    const amounts = rent
      .closest("tbody")!
      .querySelectorAll("td > span:first-child");
    expect(amounts).toHaveLength(2);
    for (const amount of amounts)
      expect(amount.className).toContain("whitespace-nowrap");
  });

  it("announces loading with shapes while the route loads", () => {
    render(<ComparisonSkeleton />);

    expect(screen.getByRole("status").textContent).toBe("Cargando…");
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

  describe("in an account", () => {
    const listings = [
      { id: "a", ...home() },
      { id: "b", ...home({ district: "Ate" }) },
    ];
    const request = vi.fn<Account["compare"]>();

    function openAccount(credits: {
      balance: number;
      paid?: string[];
      priceFrom?: number;
    }) {
      render(
        <Comparison
          account={{
            needs: { status: "saved", needs },
            listings,
            credits: {
              freeRefinements: 0,
              refinementsPerCredit: 0,
              paid: [],
              ...credits,
            },
            compare: request,
          }}
          districts={districts}
          rate={rate}
        />,
      );
    }

    function pick() {
      screen.getAllByRole("checkbox").forEach((box) => fireEvent.click(box));
    }

    beforeEach(() => {
      request.mockReset();
      request.mockResolvedValue({
        status: "delivered",
        result: compareHomes({ needs, listings, districts, rate }, ["a", "b"]),
      });
    });

    it("shows the cost, then the account's homes instead of the browser's", async () => {
      window.localStorage.setItem(
        "encaja:listings:v1",
        JSON.stringify([home()]),
      );
      openAccount({ balance: 2 });
      expect(
        screen.getByText(
          "Volver a compararlos es gratis. Te quedan 2 créditos.",
        ),
      ).toBeTruthy();
      pick();
      fireEvent.click(
        screen.getByRole("button", { name: "Comparar (1 crédito)" }),
      );

      const headers = await screen.findAllByRole("columnheader");
      expect(headers.map((cell) => cell.textContent)).toEqual(["Ate", "Lince"]);
      expect(request).toHaveBeenCalledExactlyOnceWith({
        ids: ["b", "a"],
        pay: true,
      });
    });

    it("opens a comparison already paid for without credits", async () => {
      openAccount({ balance: 0, paid: ["a,b"] });
      expect(
        screen.getByText("No tienes créditos. Aún no se pueden comprar."),
      ).toBeTruthy();
      expect(
        screen.getByRole("button", { name: "Comparar (1 crédito)" }),
      ).toHaveProperty("disabled", true);
      pick();
      fireEvent.click(screen.getByRole("button", { name: "Comparar" }));

      await screen.findByRole("table");
      expect(request).toHaveBeenCalledWith({ ids: ["b", "a"], pay: false });
    });

    it("offers to buy, once, when the credits ran out elsewhere", async () => {
      request.mockResolvedValue({ status: "no_credits" });
      openAccount({ balance: 0, paid: ["a,b"], priceFrom: 990 });
      pick();
      fireEvent.click(screen.getByRole("button", { name: "Comparar" }));
      await screen.findByRole("alert");
      pick();

      expect(screen.getAllByText(/No tienes créditos/)).toHaveLength(1);
      expect(
        screen
          .getByRole("link", { name: "Comprar créditos, desde S/ 9.90" })
          .getAttribute("href"),
      ).toBe("/creditos?volver=/comparar");
    });

    it("says that a failure is not charged twice", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      request.mockRejectedValue(new Error("offline"));
      openAccount({ balance: 1 });
      pick();
      fireEvent.click(
        screen.getByRole("button", { name: "Comparar (1 crédito)" }),
      );

      expect((await screen.findByRole("alert")).textContent).toBe(
        "No se pudo. Inténtalo otra vez: no pagarás dos veces.",
      );
    });
  });
});
