import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { SaleFacts } from "@/modules/listings/sale-facts";
import type { PurchaseNeeds } from "@/modules/needs/schema";
import { rankSales } from "./rank-sales";
import { SaleResult } from "./sale-result";
import type { SaleHome } from "./sale-schema";

const now = new Date("2026-12-26T12:00:00Z");
const needs: PurchaseNeeds = {
  operation: "buy",
  budget: { maxTotal: 200000, currency: "USD", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};
const complete: SaleFacts = {
  propertyType: "apartment",
  salePrice: { amount: 145000, currency: "USD" },
  maintenance: { amount: 420, currency: "PEN" },
  areaM2: 85,
  builtAreaM2: 80,
  ageYears: 5,
  saleCondition: "resale",
  bedrooms: 3,
  district: "Lince",
  balcony: true,
  parking: true,
  petsAllowed: true,
  furnished: false,
  address: "Av. Inventada 123",
};

function show(
  facts: Partial<SaleFacts>[],
  changes: Partial<PurchaseNeeds> = {},
  extra: Partial<SaleHome> = {},
) {
  const listings = facts.map((stated, position) => ({
    id: `invented/${position}`,
    facts: { ...complete, ...stated },
    source: { url: null },
    sharedBy: "Fuente inventada",
    lastSeenAt: now,
    ...extra,
  }));
  const shortlist = rankSales({
    needs: { ...needs, ...changes },
    listings,
    districts: [{ slug: "lince", name: "Lince" }],
    rate: { date: "2026-12-21", solesPerDollar: 3.5 },
    now,
  });
  render(<SaleResult {...shortlist} />);
}

function card() {
  return screen.getByRole("heading", { level: 2 }).closest("li")!;
}

describe("more homes for sale than five", () => {
  it("shows five, then the rest in order when asked", () => {
    const listings = Array.from({ length: 8 }, (_, n) => ({
      id: `invented/${n}`,
      facts: {
        ...complete,
        salePrice: { amount: 140000 + n, currency: "USD" as const },
      },
      source: { url: null },
      sharedBy: "Fuente inventada",
      lastSeenAt: now,
    }));
    render(
      <SaleResult
        {...rankSales({
          needs,
          listings,
          districts: [{ slug: "lince", name: "Lince" }],
          rate: null,
          now,
          limit: 20,
        })}
        paid
      />,
    );
    const prices = () =>
      screen
        .getAllByRole("heading", { level: 2 })
        .map(
          (heading) =>
            heading.closest("li")!.textContent!.match(/US\$ 140,00\d/)?.[0],
        );
    const expected = (count: number) =>
      Array.from({ length: count }, (_, n) => `US$ 140,00${n}`);

    expect(prices()).toEqual(expected(5));
    expect(screen.getByText("No usa créditos.")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Ver 3 más" }));

    expect(prices()).toEqual(expected(8));
    expect(screen.queryByRole("button", { name: /^Ver \d+ más$/ })).toBeNull();
    expect(screen.queryByText("No usa créditos.")).toBeNull();
    expect(document.activeElement).toBe(
      screen.getAllByRole("heading", { level: 2 })[5],
    );
  });
});

describe("homes for sale", () => {
  it("shows the total price, never a monthly cost or a rent", () => {
    show([{}]);

    const text = card().textContent;
    expect(text).toContain("En venta");
    expect(text).toContain("Precio totalUS$ 145,000");
    expect(text).toContain("Precio por m²US$ 1,706 (área total)");
    expect(text).toContain("Mantenimiento al mesS/ 420");
    expect(text).toContain("No incluye alcabala ni gastos notariales.");
    expect(text).toContain("Lince · 3\u00a0dormitorios · 85\u00a0m² totales");
    expect(text).toContain("Depa en Av. Inventada 123");
    expect(text).not.toMatch(/Costo al mes|Alquiler/);
  });

  it("lists the size among the advert's facts", () => {
    show([{}]);
    const facts = screen.getByRole("heading", { name: "Datos del aviso" })
      .parentElement!.textContent;

    expect(facts).toContain("Área total85 m²");
    expect(facts).toContain("Dormitorios3");
    expect(facts).toContain("Área construida80 m²");
    cleanup();

    show([{ areaM2: null, bedrooms: null }]);
    expect(card().textContent).toContain("Área construida80 m²");
    expect(card().textContent).not.toMatch(/Dormitorios\d/);
  });

  it("keeps the other facts under their own button", () => {
    show([{}]);
    const [size, others] = card()
      .textContent!.split("Datos del aviso")[1]!
      .split("Ver más datos");

    expect(size).toContain("Área total85 m²");
    expect(size).not.toContain("Estado");
    expect(others).toContain("EstadoDe segunda");
    expect(others).not.toContain("Área total");
  });

  it("offers a mortgage estimate only when the total price is known", () => {
    show([{ salePrice: null }]);
    expect(screen.queryByText("Cuota mensual referencial")).toBeNull();
    cleanup();

    show([{}]);
    expect(screen.getByText("Cuota mensual referencial")).toBeTruthy();
  });

  it("says that the list is not the whole market", () => {
    show([{}]);

    expect(
      screen.getByText(/no incluye toda la oferta del mercado/),
    ).toBeTruthy();
  });

  it("names the built area when the total one is missing", () => {
    show([{ areaM2: null }]);

    expect(card().textContent).toContain("80\u00a0m² construidos");
    expect(card().textContent).toContain("(área construida)");
  });

  it("shows the advert's price next to the converted total", () => {
    show([{ salePrice: { amount: 507500, currency: "PEN" } }]);

    expect(card().textContent).toContain("Precio totalUS$ 145,000");
    expect(card().textContent).toContain("Precio del avisoS/ 507,500");
  });

  it("keeps a home with missing facts and asks the seller about them", () => {
    show(
      [{ salePrice: null, maintenance: null, parking: null, ageYears: null }],
      { parking: { priority: "must" } },
    );

    expect(card().textContent).toContain("Precio totalno indicado");
    expect(card().textContent).toContain("Mantenimiento al mesno indicado");
    expect(card().textContent).toContain(
      "Por confirmar: presupuesto, estacionamiento",
    );
    expect(screen.getByText(/y 4 preguntas al vendedor/)).toBeTruthy();
    const box = screen.getByRole("heading", {
      name: "Preguntas para el vendedor",
    }).parentElement!;
    const questions = within(box)
      .getAllByRole("listitem")
      .map(({ textContent }) => textContent);
    expect(questions).toContain(
      "Estacionamiento (obligatorio): no indicado. ¿Incluye cochera o se vende aparte?",
    );
    expect(questions).toContain(
      "Mantenimiento: no indicado. ¿Cuánto es al mes y qué incluye?",
    );
  });

  it("shows a home's address once", () => {
    show([{}]);

    expect(card().textContent).toContain("Depa en Av. Inventada 123");
    expect(card().textContent).toContain(
      "Dirección del aviso: Av. Inventada 123",
    );
  });

  const mapQuery = () => {
    const link = screen.getByRole("link", {
      name: "Abrir en Google Maps, aviso 1. Sale de encaja, en otra pestaña",
    });
    return new URL(link.getAttribute("href")!).searchParams.get("query");
  };

  it("links a home's address to Google Maps", () => {
    show([{}]);

    expect(mapQuery()).toBe("Av. Inventada 123, Lince");
  });

  it("links the coordinates of a home with no address", () => {
    const coordinates = {
      latitude: -12.000001,
      longitude: -77.000002,
      approximate: true,
    };
    show([{ address: null }], {}, { coordinates });

    expect(card().textContent).toContain("Dirección: no indicado");
    expect(card().textContent).toContain("(lugar aproximado)");
    expect(
      screen.getByRole("link", { name: /Google Maps/ }).getAttribute("href"),
    ).toContain("query=-12.000001%2C-77.000002");
  });

  it("has no link without an address or coordinates", () => {
    show([{ address: null }]);

    expect(card().textContent).toContain("Dirección: no indicado");
    expect(screen.queryByRole("link", { name: /Google Maps/ })).toBeNull();
  });

  it("has neither line nor link on the buyer's own advert", () => {
    show([{}], {}, { sharedBy: undefined });

    expect(card().textContent).not.toContain("Dirección:");
    expect(screen.queryByRole("link", { name: /Google Maps/ })).toBeNull();
  });

  it("asks about pets only when the buyer needs them", () => {
    show([{ petsAllowed: null }]);

    expect(screen.queryByText(/permite mascotas/)).toBeNull();
    expect(card().textContent).toContain("Mascotasno indicado");
  });

  it("says when a home has not been seen for days", () => {
    show([{}], {}, { lastSeenAt: new Date("2026-12-10T12:00:00Z") });

    expect(card().textContent).toContain("Visto por última vez el 10 dic");
  });

  it("states a checked feature once", () => {
    show([{}], { parking: { priority: "nice" } });

    expect(card().textContent).toContain("Tiene estacionamiento");
    expect(card().textContent).not.toContain("EstacionamientoSí");
    expect(card().textContent).toContain("BalcónSí");
  });

  it.each([
    [{ address: null }, "¿Cuál es la dirección?"],
    [{ saleCondition: null }, "¿Es de estreno o de segunda?"],
    [{ builtAreaM2: null }, "¿Cuántos m² construidos tiene?"],
    [{ areaM2: null }, "¿Cuántos m² totales tiene?"],
  ])("asks the seller about %o", (facts, question) => {
    show([facts]);

    expect(card().textContent).toContain(question);
  });

  it("shows a price it can't convert as the advert states it", () => {
    show([{ salePrice: { amount: 500000, currency: null } }], {
      budget: { maxTotal: 200000, currency: "USD", priority: "nice" },
    });

    expect(card().textContent).toContain(
      "Precio total500,000 (moneda no indicada)",
    );
    expect(card().textContent).toContain("Precio por m²sin calcular");
  });

  it("says when there are no adverts for sale", () => {
    show([]);

    expect(screen.getByText("Aún no tenemos avisos en venta.")).toBeTruthy();
  });

  it("says what excluded every home", () => {
    show([{ salePrice: { amount: 900000, currency: "USD" } }]);

    expect(screen.getByRole("status").textContent).toContain(
      "Lo que más descartó: Presupuesto (1 de 1).",
    );
  });
});
