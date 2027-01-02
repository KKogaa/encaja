import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Credits } from "@/modules/credits/schema";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { SavedListing } from "@/modules/listings/schema";
import type { Needs } from "@/modules/needs/schema";
import type { AdjustReading } from "./adjust-request";
import type { OpenShortlist } from "./offer";
import { rankListings } from "./rank-listings";
import type { ShortlistResult } from "./schema";
import { Shortlist } from "./shortlist";

const needs: Needs = {
  budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};
const districts = [{ slug: "lince", name: "Lince" }];
const open = vi.fn<OpenShortlist>();
const read = vi.fn<() => Promise<AdjustReading>>();
const explain = async () => [];

function home(amount: number): SavedListing {
  return {
    id: `home-${amount}`,
    facts: {
      ...nothingStated,
      rent: { amount, currency: "PEN" },
      maintenance: "included",
      areaM2: 60,
      bedrooms: 2,
      district: "Lince",
    },
    providedByRenter: [],
    source: { kind: "pasted", permission: "none", url: null },
  };
}

function ranked(...amounts: number[]) {
  return rankListings(
    {
      needs,
      listings: amounts.map(home),
      districts,
      rate: null,
    },
    undefined,
    20,
  );
}

function page(
  credits: Partial<Credits>,
  shortlist?: ShortlistResult,
  saved = needs,
  extractoUnavailable = false,
) {
  return (
    <Shortlist
      account={{
        needs: { status: "saved", needs: saved },
        saveNeeds: async () => {},
        hasOwnListings: true,
        shortlist,
        extractoUnavailable,
        credits: {
          balance: 0,
          freeRefinements: 0,
          refinementsPerCredit: 3,
          paid: [],
          ...credits,
        },
        open,
        visits: {},
        saveVisit: async () => {},
      }}
      districts={districts}
      rate={null}
      explain={explain}
      adjuster={{ read, maxTextLength: 600, stepShare: 0.1 }}
    />
  );
}

describe("Shortlist paid with credits", () => {
  beforeEach(() => {
    open.mockReset();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("shows the cost and the balance before spending", () => {
    open.mockResolvedValue("delivered");
    render(page({ balance: 3 }));
    expect(
      screen.getByText("Incluye 3 ajustes. Te quedan 3 créditos."),
    ).toBeTruthy();
    expect(open).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: "Ver mis opciones (1 crédito)" }),
    );

    expect(open).toHaveBeenCalledExactlyOnceWith({ pay: true });
  });

  it("shows the rest of a paid list without opening or paying again", () => {
    render(page({}, ranked(1000, 1100, 1200, 1300, 1400, 1500)));

    expect(screen.getByText("No usa créditos.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ver 1 más" }));

    expect(open).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
  });

  it("opens a free refinement without agreeing to pay", () => {
    open.mockResolvedValue("delivered");
    render(page({ freeRefinements: 1 }));
    expect(screen.getByText("Gratis: usa tu último ajuste.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Ver mis opciones" }));

    expect(open).toHaveBeenCalledExactlyOnceWith({ pay: false });
  });

  it("says how many free adjustments a new list can use", () => {
    render(page({ freeRefinements: 2 }));

    expect(screen.getByText("Gratis: usa 1 de tus 2 ajustes.")).toBeTruthy();
  });

  it.each([
    [{ freeRefinements: 2 }, "Te quedan 2 ajustes gratis."],
    [{ freeRefinements: 1 }, "Te queda 1 ajuste gratis."],
    [
      {},
      "No tienes créditos para ver otra lista. Cuesta 1 crédito e incluye 3 ajustes.",
    ],
    [
      { balance: 1, refinementsPerCredit: 1 },
      "La lista nueva cuesta 1 crédito e incluye 1 ajuste. Te queda 1 crédito.",
    ],
    [
      { balance: 1, refinementsPerCredit: 0 },
      "La lista nueva cuesta 1 crédito. Te queda 1 crédito.",
    ],
  ])("says under the adjust box what a change uses: %o", (credits, cost) => {
    render(page(credits, ranked(2000)));

    expect(screen.getByText(cost)).toBeTruthy();
  });

  it.each([
    [1, "Incluye 1 ajuste. Te quedan 2 créditos."],
    [0, "Te quedan 2 créditos."],
  ])("follows a list that includes %i changes", (included, hint) => {
    render(page({ balance: 2, refinementsPerCredit: included }));

    expect(screen.getByText(hint)).toBeTruthy();
  });

  it("says plainly when there are no credits", () => {
    render(page({}));

    expect(screen.getByRole("status").textContent).toContain(
      "No tienes créditos. Aún no se pueden comprar.",
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(
      screen.getByText(
        "Una lista cuesta 1 crédito e incluye 3 ajustes. Si nada encaja, no pagas.",
      ),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Cambiar mis necesidades" })
        .getAttribute("href"),
    ).toBe("/necesidades");
  });

  it("offers to buy, with the lowest price, once packs are on sale", () => {
    render(page({ priceFrom: 990 }));

    expect(screen.getByRole("status").textContent).toBe(
      "Te falta 1 crédito para verlos.",
    );
    expect(
      screen
        .getByRole("link", { name: "Comprar créditos, desde S/ 9.90" })
        .getAttribute("href"),
    ).toBe("/creditos?volver=/opciones");
    expect(
      screen.getByText(
        "Una lista cuesta 1 crédito e incluye 3 ajustes. Si nada encaja, no pagas.",
      ),
    ).toBeTruthy();
  });

  it("says that nothing is paid when nothing fits", () => {
    render(page({ balance: 1 }, ranked(9000)));

    expect(screen.getByRole("status").textContent).toContain(
      "Si nada encaja, no pagas.",
    );
  });

  it.each([
    ["busy", async () => "busy" as const, /Tienes otro pedido en curso/],
    ["failed", () => Promise.reject(new Error("offline")), /no pagarás dos/],
  ])("explains a %s request", async (_, answer, message) => {
    open.mockImplementation(answer);
    render(page({ balance: 1 }));

    fireEvent.click(
      screen.getByRole("button", { name: "Ver mis opciones (1 crédito)" }),
    );

    expect((await screen.findByRole("alert")).textContent).toMatch(message);
    expect(
      screen.getByRole("button", { name: "Ver mis opciones (1 crédito)" }),
    ).toHaveProperty("disabled", false);
  });

  it.each([false, true])(
    "says in one notice that nothing was charged when homes couldn't be loaded, already warned: %s",
    async (extractoUnavailable) => {
      open.mockResolvedValue("homes_unavailable");
      render(page({ balance: 1 }, undefined, needs, extractoUnavailable));

      fireEvent.click(
        screen.getByRole("button", { name: "Ver mis opciones (1 crédito)" }),
      );

      expect(await screen.findByText(/No se cobró nada/)).toBeTruthy();
      expect(screen.getByRole("alert").textContent).toBe(
        "No pudimos cargar todos los avisos compartidos. Vuelve a intentarlo en unos minutos. No se cobró nada.",
      );
    },
  );

  it("drops the nothing-charged notice once the needs are adjusted", async () => {
    open.mockResolvedValue("homes_unavailable");
    read.mockResolvedValue({
      status: "read",
      request: {
        changes: [
          {
            need: "budget",
            action: "higher",
            value: null,
            currency: null,
            priority: null,
            districts: [],
          },
        ],
        near: [],
        other: [],
        homeKind: null,
      },
    });
    const { rerender } = render(page({ balance: 1 }));
    fireEvent.click(
      screen.getByRole("button", { name: "Ver mis opciones (1 crédito)" }),
    );
    await screen.findByText(/No se cobró nada/);
    rerender(page({ balance: 1 }, ranked(9000)));
    fireEvent.change(screen.getByLabelText("¿Qué quieres ajustar?"), {
      target: { value: "puedo pagar más" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ajustar" }));
    await screen.findByRole("status", { name: "Qué cambió" });

    expect(screen.queryByText(/No se cobró nada/)).toBeNull();
  });

  it("shows what changed and the cost when the free adjustments are used", async () => {
    read.mockResolvedValue({
      status: "read",
      request: {
        changes: [
          {
            need: "budget",
            action: "lower",
            value: null,
            currency: null,
            priority: null,
            districts: [],
          },
        ],
        near: [],
        other: [],
        homeKind: null,
      },
    });
    const { rerender } = render(page({ balance: 2 }, ranked(2000, 2900)));
    expect(
      screen.getByText(
        "La lista nueva cuesta 1 crédito e incluye 3 ajustes. Te quedan 2 créditos.",
      ),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText("¿Qué quieres ajustar?"), {
      target: { value: "más barato" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ajustar" }));
    const summary = await screen.findByRole("status", { name: "Qué cambió" });

    rerender(page({ balance: 2 }));

    expect(summary.textContent).toContain("S/ 2,700");
    expect(summary.textContent).not.toContain("Salieron de la lista");
    expect(screen.getByRole("button", { name: "Deshacer" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Ver mis opciones (1 crédito)" }),
    ).toBeTruthy();
  });
});
