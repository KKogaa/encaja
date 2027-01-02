import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Listing } from "@/modules/listings/schema";
import type { Needs } from "@/modules/needs/schema";
import type { AdjustReading, AdjustRequest } from "./adjust-request";
import { rankListings } from "./rank-listings";
import { Shortlist } from "./shortlist";

const needs: Needs = {
  budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
  areaM2: { min: 70, priority: "nice" },
};
const districts = [{ slug: "lince", name: "Lince" }];
const read = vi.fn<() => Promise<AdjustReading>>();
const explain = async () => [];
const adjuster = { read, maxTextLength: 600, stepShare: 0.1 };

function home(amount: number, areaM2: number): Listing {
  return {
    facts: {
      ...nothingStated,
      rent: { amount, currency: "PEN" },
      maintenance: "included",
      areaM2,
      bedrooms: 2,
      district: "Lince",
    },
    providedByRenter: [],
    source: { kind: "pasted", permission: "none", url: null },
  };
}

const listings = [home(2800, 80), home(2500, 65)];

function lower(...fields: ("areaM2" | "budget")[]): AdjustRequest["changes"] {
  return fields.map((need) => ({
    need,
    action: "lower",
    value: null,
    currency: null,
    priority: null,
    districts: [],
  }));
}

function understands(request: Partial<AdjustRequest>) {
  read.mockResolvedValue({
    status: "read",
    request: { homeKind: null, changes: [], near: [], other: [], ...request },
  });
}

function ask(text: string) {
  fireEvent.change(screen.getByLabelText("¿Qué quieres ajustar?"), {
    target: { value: text },
  });
  fireEvent.click(screen.getByRole("button", { name: "Ajustar" }));
}

function summary() {
  return screen.findByRole("status", { name: "Qué cambió" });
}

function homes() {
  return screen
    .getAllByRole("heading", { level: 2 })
    .map((heading) => heading.closest("li")?.textContent);
}

function storedNeeds() {
  return JSON.parse(window.localStorage.getItem("encaja:needs:v1") ?? "null");
}

function openInBrowser() {
  window.localStorage.setItem("encaja:needs:v1", JSON.stringify(needs));
  window.localStorage.setItem("encaja:listings:v1", JSON.stringify(listings));
  render(
    <Shortlist
      districts={districts}
      rate={null}
      explain={explain}
      adjuster={adjuster}
    />,
  );
}

function openInAccount(saveNeeds: (next: Needs) => Promise<void>) {
  render(
    <Shortlist
      account={{
        needs: { status: "saved", needs },
        saveNeeds,
        hasOwnListings: true,
        extractoUnavailable: false,
        shortlist: rankListings({
          needs,
          listings: listings.map((listing, position) => ({
            ...listing,
            id: `listing-${position}`,
          })),
          districts,
          rate: null,
        }),
        credits: {
          balance: 0,
          freeRefinements: 3,
          refinementsPerCredit: 3,
          paid: [],
        },
        open: vi.fn(),
        visits: {},
        saveVisit: async () => {},
      }}
      districts={districts}
      rate={null}
      explain={explain}
      adjuster={adjuster}
    />,
  );
}

describe("adjusting the shortlist", () => {
  beforeEach(() => {
    window.localStorage.clear();
    read.mockReset();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("shows the changed needs and how the ranking moved", async () => {
    understands({ changes: lower("areaM2", "budget") });
    openInBrowser();

    ask("menos área, pero más barato");

    const changed = within(await summary());
    expect(
      changed.getAllByRole("listitem").map((item) => item.textContent),
    ).toEqual([
      "Presupuesto: S/ 3,000 (obligatorio) → S/ 2,700 (obligatorio)",
      "Área: 70 m² (deseable) → 63 m² (deseable)",
      "Tipo por confirmar, 2\u00a0dormitorios, 80\u00a0m² · Lince · S/ 2,800: no cumple Presupuesto",
    ]);
    expect(homes()).toEqual([expect.stringContaining("Antes: 2.º")]);
    expect(storedNeeds().budget.maxMonthly).toBe(2700);
  });

  it("goes back to the needs it had", async () => {
    understands({ changes: lower("budget") });
    openInBrowser();
    ask("más barato");

    fireEvent.click(
      within(await summary()).getByRole("button", { name: "Deshacer" }),
    );

    await vi.waitFor(() => expect(homes()).toHaveLength(2));
    expect(screen.queryByRole("status", { name: "Qué cambió" })).toBeNull();
    expect(storedNeeds()).toEqual(needs);
  });

  it("says when the change cannot be undone", async () => {
    understands({ changes: lower("budget") });
    const saveNeeds = vi
      .fn<(next: Needs) => Promise<void>>()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("no database"));
    openInAccount(saveNeeds);
    ask("más barato");

    fireEvent.click(
      within(await summary()).getByRole("button", { name: "Deshacer" }),
    );

    expect((await screen.findByRole("alert")).textContent).toBe(
      "No pudimos deshacer el cambio.",
    );
  });

  it("keeps an undo made while the next request is read", async () => {
    understands({ changes: lower("budget") });
    openInBrowser();
    ask("más barato");
    const first = within(await summary());

    const { promise, resolve: answer } = Promise.withResolvers<AdjustReading>();
    read.mockReturnValue(promise);
    ask("menos área");
    fireEvent.click(first.getByRole("button", { name: "Deshacer" }));
    await vi.waitFor(() => expect(storedNeeds()).toEqual(needs));
    answer({
      status: "read",
      request: {
        homeKind: null,
        changes: lower("areaM2"),
        near: [],
        other: [],
      },
    });

    await vi.waitFor(() => expect(storedNeeds().areaM2.min).toBe(63));
    expect(storedNeeds().budget.maxMonthly).toBe(3000);
  });

  it("says it cannot judge proximity and keeps everything", async () => {
    understands({ near: ["cerca de mi trabajo"] });
    const saveNeeds = vi.fn<(next: Needs) => Promise<void>>();
    openInAccount(saveNeeds);

    ask("algo cerca de mi trabajo");

    const said = (await summary()).textContent;
    expect(said).toContain("No podemos juzgar la cercanía");
    expect(said).toContain("No cambiamos nada.");
    expect(saveNeeds).not.toHaveBeenCalled();
  });

  it("saves the adjusted needs to the account", async () => {
    const [area] = lower("areaM2");
    understands({ changes: [{ ...area!, action: "higher" }] });
    const saveNeeds = vi.fn<(next: Needs) => Promise<void>>();
    openInAccount(saveNeeds);

    ask("más área");

    expect((await summary()).textContent).toContain(
      "Tus opciones quedaron en el mismo orden.",
    );
    expect(saveNeeds).toHaveBeenCalledWith({
      ...needs,
      areaM2: { min: 77, priority: "nice" },
    });
  });

  it("changes nothing when the change cannot be saved", async () => {
    understands({ changes: lower("budget") });
    openInAccount(() => Promise.reject(new Error("no database")));

    ask("más barato");

    expect((await screen.findByRole("alert")).textContent).toBe(
      "No pudimos guardar el cambio.",
    );
    expect(homes()).toHaveLength(2);
  });

  it("says when the request could not be read", async () => {
    read.mockResolvedValue({ status: "failed" });
    openInBrowser();

    ask("más barato");

    expect((await screen.findByRole("alert")).textContent).toContain(
      "No pudimos leerlo.",
    );
    expect(storedNeeds()).toEqual(needs);
  });
});
