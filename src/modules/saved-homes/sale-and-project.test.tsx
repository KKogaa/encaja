import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nothingStatedForSale } from "@/modules/listings/sale-listing";
import { ProjectCard } from "@/modules/shortlist/project-card";
import type { ProjectHome } from "@/modules/shortlist/project-matches";
import { SaleMatchItem } from "@/modules/shortlist/sale-match-item";
import type { SaleHome, SaleMatch } from "@/modules/shortlist/sale-schema";
import { SavedList } from "./saved-list";
import { BrowserSavedHomesProvider } from "./saved-homes-provider";
import type { SavedHomeView } from "./schema";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

const key = "encaja:saved-homes:v1";
const districts = [{ slug: "lince", name: "Lince" }];

const sale: SaleHome = {
  id: "extracto-sales/S1",
  facts: {
    ...nothingStatedForSale,
    propertyType: "house",
    district: "Lince",
    salePrice: { amount: 390000, currency: "USD" },
  },
  source: { url: "https://portal.example/S1" },
  sharedBy: "Portal Ejemplo",
};

const project: ProjectHome = {
  id: "extracto-projects/P1",
  facts: {
    priceFrom: { amount: 430000, currency: "PEN" },
    areaM2: { min: 48, max: 92 },
    bedrooms: { min: 1, max: 3 },
    district: "Lince",
    stage: "construction",
  },
  url: "https://portal.example/P1",
  sharedBy: "Portal Ejemplo",
  lastSeenAt: new Date(),
};

const saleMatch: SaleMatch = {
  listing: sale,
  totalPrice: { status: "unknown" },
  pricePerM2: { status: "unknown", reason: "missing_area" },
  unconfirmed: false,
  checks: [],
  explanation: {
    unknowns: [],
    tradeoffs: [],
    reasons: [],
    pricePerM2: { status: "unknown", reason: "missing_area" },
    pricePerM2Text: "-",
    maintenanceText: null,
  },
};

beforeEach(() => window.localStorage.clear());

describe("saving a home for sale or a project while signed out", () => {
  it("keeps the kind, district and price shown on the card", () => {
    render(
      <BrowserSavedHomesProvider districts={districts} canSignIn>
        <ul>
          <SaleMatchItem match={saleMatch} number={1} />
          <ProjectCard
            match={{
              project,
              priceFrom: null,
              unconfirmed: false,
              fit: "",
              known: [],
              questions: [],
            }}
          />
        </ul>
      </BrowserSavedHomesProvider>,
    );

    for (const button of screen.getAllByRole("button", { name: /^Guardar:/ }))
      fireEvent.click(button);

    expect(JSON.parse(window.localStorage.getItem(key) ?? "[]")).toMatchObject([
      {
        id: "extracto-projects/P1",
        kind: "project",
        district: "lince",
        price: { amount: 430000, currency: "PEN" },
      },
      {
        id: "extracto-sales/S1",
        kind: "sale",
        district: "lince",
        price: { amount: 390000, currency: "USD" },
      },
    ]);
  });
});

describe("the saved list with a sale and a project", () => {
  const kept = {
    status: "live",
    savedAt: "2026-12-12T12:00:00.000Z",
    districtSlug: "lince",
  } as const;
  const homes: SavedHomeView[] = [
    { ...kept, kind: "sale", id: sale.id, storedIds: [sale.id], home: sale },
    {
      ...kept,
      kind: "project",
      id: project.id,
      storedIds: [project.id],
      home: project,
    },
  ];

  it("shows today's price, no reasons, and removes by name", () => {
    const remove = vi.fn().mockResolvedValue("removed");
    render(<SavedList initialHomes={homes} remove={remove} undo={vi.fn()} />);

    screen.getByText("US$ 390,000");
    screen.getByText("desde");
    screen.getByText("S/ 430,000");
    expect(screen.queryByText(/Por qué encaja|tu máximo/)).toBeNull();
    expect(screen.queryByRole("button", { name: /^Guard/ })).toBeNull();

    fireEvent.click(
      screen.getByRole("button", { name: "Quitar Proyecto en Lince" }),
    );
    expect(remove).toHaveBeenCalledWith({ id: project.id });
  });

  it("shows how a sale price and a from price changed", () => {
    const changed = homes.map((view) => ({
      ...view,
      priceWhenSaved:
        view.kind === "sale"
          ? ({ amount: 385000, currency: "USD" } as const)
          : ({ amount: 450000, currency: "PEN" } as const),
    }));
    render(
      <SavedList initialHomes={changed} remove={vi.fn()} undo={vi.fn()} />,
    );

    screen.getByText(
      "El precio subió US$ 5,000 desde que lo guardaste: de US$ 385,000 a US$ 390,000",
    );
    screen.getByText(
      "El precio «desde» bajó S/ 20,000 desde que lo guardaste: de S/ 450,000 a S/ 430,000",
    );
  });

  it.each([
    ["sale", "Aviso en venta en Lince"],
    ["project", "Proyecto en Lince"],
  ] as const)("names a gone %s without a price", (kind, title) => {
    render(
      <SavedList
        initialHomes={[
          {
            ...kept,
            status: "gone",
            kind,
            id: "x/1",
            storedIds: ["x/1"],
            districtName: "Lince",
          },
        ]}
        remove={vi.fn()}
        undo={vi.fn()}
      />,
    );
    screen.getByRole("heading", { name: title });
    expect(screen.queryByText(/S\/|US\$/)).toBeNull();
  });
});
