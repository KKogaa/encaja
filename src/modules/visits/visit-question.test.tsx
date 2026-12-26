import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Listing } from "@/modules/listings/schema";
import { forgetStoredListings, storeListing } from "@/modules/listings/storage";
import type { Needs } from "@/modules/needs/schema";
import { rankListings } from "@/modules/shortlist/rank-listings";
import { Shortlist } from "@/modules/shortlist/shortlist";
import type { VisitAnswer, Visits } from "./schema";

const needs: Needs = {
  budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};
const districts = [{ slug: "lince", name: "Lince" }];
const home: Listing = {
  facts: {
    ...nothingStated,
    rent: { amount: 2000, currency: "PEN" },
    maintenance: "included",
    areaM2: 60,
    bedrooms: 2,
    district: "Lince",
  },
  providedByRenter: [],
  source: { kind: "pasted", permission: "none", url: null },
};
const explain = async () => [];
const paid = {
  hasOwnListings: true,
  extractoUnavailable: false,
  shortlist: rankListings({
    needs,
    listings: [{ id: "one", ...home }],
    districts,
    rate: null,
  }),
  credits: {
    balance: 0,
    onSale: false,
    freeRefinements: 3,
    refinementsPerCredit: 3,
    paid: [],
  },
  open: vi.fn(),
};

function open(account?: {
  visits: Visits;
  saveVisit: (answer: VisitAnswer) => Promise<void>;
}) {
  return render(
    <Shortlist
      account={
        account && {
          needs: { status: "saved", needs },
          saveNeeds: vi.fn(),
          ...paid,
          ...account,
        }
      }
      districts={districts}
      rate={null}
      explain={explain}
      adjuster={{ read: vi.fn(), maxTextLength: 600, stepShare: 0.1 }}
    />,
  );
}

function openDetails() {
  fireEvent.click(screen.getByText("Ver detalles"));
}

function answer(choice: "Sí" | "No", reason?: string) {
  fireEvent.click(screen.getByRole("button", { name: choice }));
  if (reason !== undefined)
    fireEvent.change(screen.getByLabelText("Motivo (opcional)"), {
      target: { value: reason },
    });
  fireEvent.click(screen.getByRole("button", { name: "Guardar respuesta" }));
}

function pressed(choice: "Sí" | "No") {
  return screen
    .getByRole("button", { name: choice })
    .getAttribute("aria-pressed");
}

function reasonShown() {
  return screen.getByLabelText<HTMLInputElement>("Motivo (opcional)").value;
}

function stored() {
  return JSON.parse(window.localStorage.getItem("encaja:visits:v1") ?? "null");
}

describe("the visit question", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
    window.localStorage.setItem("encaja:needs:v1", JSON.stringify(needs));
    storeListing(home);
  });

  it("keeps one answer per listing and lets the renter change it", async () => {
    const first = open();
    openDetails();
    answer("Sí", "  Cerca del trabajo ");
    await screen.findByText("Respuesta guardada.");
    first.unmount();

    open();
    openDetails();
    expect(pressed("Sí")).toBe("true");
    expect(reasonShown()).toBe("Cerca del trabajo");

    answer("No", "");
    await screen.findByText("Respuesta guardada.");
    expect(stored()).toEqual({ "0": { wouldVisit: false, reason: "" } });
  });

  it("forgets the answer with the listing", async () => {
    open();
    openDetails();
    answer("No");
    await screen.findByText("Respuesta guardada.");

    forgetStoredListings();

    expect(stored()).toBeNull();
  });

  it("does not give a new list the answers of an unreadable one", () => {
    window.localStorage.setItem(
      "encaja:visits:v1",
      JSON.stringify({ "0": { wouldVisit: true, reason: "" } }),
    );
    window.localStorage.setItem("encaja:listings:v1", "broken");

    storeListing(home);

    expect(stored()).toBeNull();
  });

  it("can retry without retyping when the account cannot save", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const saveVisit = vi
      .fn<(answer: VisitAnswer) => Promise<void>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue();
    open({ visits: {}, saveVisit });
    openDetails();

    answer("Sí", "Buena zona");
    expect((await screen.findByRole("alert")).textContent).toBe(
      "No se guardó. Inténtalo de nuevo.",
    );
    expect(pressed("Sí")).toBe("true");
    expect(reasonShown()).toBe("Buena zona");

    fireEvent.click(screen.getByRole("button", { name: "Guardar respuesta" }));
    await screen.findByText("Respuesta guardada.");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(saveVisit).toHaveBeenLastCalledWith({
      listingId: "one",
      wouldVisit: true,
      reason: "Buena zona",
    });
  });

  it("does not ask for the explanation again when the page refreshes", async () => {
    const account = {
      needs: { status: "saved" as const, needs },
      saveNeeds: vi.fn(),
      ...paid,
      visits: {},
      saveVisit: vi.fn(),
    };
    const first = vi.fn(async () => []);
    const refreshed = vi.fn(async () => []);
    const props = { account, districts, rate: null };
    const page = render(
      <Shortlist
        {...props}
        explain={first}
        adjuster={{ read: vi.fn(), maxTextLength: 600, stepShare: 0.1 }}
      />,
    );

    page.rerender(
      <Shortlist
        {...props}
        explain={refreshed}
        adjuster={{ read: vi.fn(), maxTextLength: 600, stepShare: 0.1 }}
      />,
    );
    await screen.findByText("Ver detalles");

    expect(first).toHaveBeenCalledOnce();
    expect(refreshed).not.toHaveBeenCalled();
  });

  it("can retry when the browser blocks saving", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    open();
    openDetails();
    const blocked = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("blocked");
      });

    answer("No", "Muy lejos");
    await screen.findByRole("alert");
    blocked.mockRestore();
    fireEvent.click(screen.getByRole("button", { name: "Guardar respuesta" }));

    await screen.findByText("Respuesta guardada.");
    expect(stored()).toEqual({
      "0": { wouldVisit: false, reason: "Muy lejos" },
    });
  });
});
