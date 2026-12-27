import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Facts, Listing } from "@/modules/listings/schema";
import type { Needs } from "@/modules/needs/schema";
import { selectSharedHomes } from "./rank-listings";
import { sharedHome } from "./shared-home";
import type { Adjuster } from "./adjust-request";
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
    lastSeenAt: null,
    source: {
      name: "Inmobiliaria de Prueba",
      allows: { photos: false, paidUse: false, assistant: false },
    },
  });
}

function server(homes: ReturnType<typeof shared>[]) {
  return vi.fn(async (asked: Needs) => ({
    ...selectSharedHomes({
      needs: asked,
      listings: homes,
      districts,
      rate: null,
    }),
    extractoUnavailable: false,
  }));
}

async function open(
  listings: Listing[],
  homes: ReturnType<typeof shared>[],
  {
    selectShared = server(homes),
    read = vi.fn<Adjuster["read"]>(),
  }: {
    selectShared?: ReturnType<typeof server>;
    read?: Adjuster["read"];
  } = {},
) {
  window.localStorage.setItem("encaja:needs:v1", JSON.stringify(needs));
  window.localStorage.setItem("encaja:listings:v1", JSON.stringify(listings));
  render(
    <Shortlist
      selectShared={selectShared}
      districts={districts}
      rate={null}
      explain={async () => []}
      adjuster={{ read, maxTextLength: 600, stepShare: 0.1 }}
    />,
  );
  await waitFor(() =>
    expect(screen.queryByText("Buscando los que mejor encajan…")).toBeNull(),
  );
  return selectShared;
}

function adjust() {
  fireEvent.change(screen.getByLabelText("¿Qué quieres ajustar?"), {
    target: { value: "más barato" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Ajustar" }));
}

const cheaper: Adjuster["read"] = async () => ({
  status: "read",
  request: {
    homeKind: null,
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
  },
});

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

const notLoaded =
  "No pudimos cargar todos los avisos compartidos. Vuelve a intentarlo en unos minutos.";

function seen(at: string) {
  return { ...shared("A-1", 2000), lastSeenAt: new Date(at) };
}

describe("Shortlist with shared listings", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.useRealTimers());

  it("says once that some homes couldn't be loaded and shows the rest", async () => {
    const answer = server([shared("A-1", 2000)]);
    const selectShared = vi.fn(async (asked: Needs) => ({
      ...(await answer(asked)),
      extractoUnavailable: true,
    }));

    await open([], [], { selectShared });

    expect(screen.getByRole("alert").textContent).toBe(notLoaded);
    expect(ranked()).toHaveLength(1);
  });

  it.each([
    [
      "more than 2 days ago, by its date in Lima",
      "2026-12-21T03:00:00Z",
      `${label}\u00a0· Visto por última vez el 20 dic`,
    ],
    ["in the last 2 days", "2026-12-24T12:00:00Z", label],
  ])("shows a home last seen %s", async (_, at, line) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-26T12:00:00Z"));

    await open([], [seen(at)]);

    expect(ranked()[0]?.sharedBy).toBe(line);
  });

  it("ranks shared homes with mine by the same rules and labels them", async () => {
    await open(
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
      { cost: "S/ 900 (incompleto)", sharedBy: label, asksToVisit: false },
      { cost: "S/ 2,000", sharedBy: undefined, asksToVisit: true },
      { cost: "S/ 2,000", sharedBy: label, asksToVisit: false },
      { cost: "S/ 2,600", sharedBy: undefined, asksToVisit: true },
    ]);
  });

  it("still ranks my listings when no shared one fits", async () => {
    await open(
      [own(2000)],
      [shared("A", 5000), shared("B", 900, { district: "Ate" })],
    );

    expect(ranked()).toEqual([
      { cost: "S/ 2,000", sharedBy: undefined, asksToVisit: true },
    ]);
  });

  it("ranks shared homes for a renter with no listings of their own", async () => {
    await open([], [shared("A", 1500)]);

    expect(ranked()).toMatchObject([{ sharedBy: label }]);
    expect(
      screen
        .getByRole("link", { name: "Agregar un aviso" })
        .getAttribute("href"),
    ).toBe("/avisos");
    expect(screen.queryByRole("link", { name: "Comparar avisos" })).toBeNull();
    expect(screen.getByLabelText("¿Qué quieres ajustar?")).toBeTruthy();
  });

  it("offers comparing when two shared homes fit with no own listings", async () => {
    await open([], [shared("A", 1500), shared("B", 1800)]);

    expect(
      screen
        .getByRole("link", { name: "Comparar avisos" })
        .getAttribute("href"),
    ).toBe("/comparar");
    expect(screen.queryByRole("link", { name: "Agregar un aviso" })).toBeNull();
  });

  it("sends the server my needs and none of my listings", async () => {
    const selectShared = await open([own(2000)], [shared("A", 1500)]);

    expect(selectShared.mock.calls).toEqual([[needs]]);
  });

  it("names the need that excluded most among all homes", async () => {
    await open(
      [own(5000)],
      [
        shared("A", 5000),
        shared("B", 900, { district: "Ate" }),
        shared("C", 900, { district: "Ate" }),
        shared("D", 900, { district: "Ate" }),
      ],
    );

    expect(
      screen.getByText("Lo que más descartó: Distrito (3 de 5)."),
    ).toBeTruthy();
  });

  it("asks the server again when the needs are adjusted", async () => {
    const selectShared = await open(
      [],
      [shared("A", 1500), shared("B", 2900)],
      {
        read: cheaper,
      },
    );

    adjust();

    await waitFor(() => expect(ranked()).toHaveLength(1));
    expect(selectShared).toHaveBeenCalledTimes(2);
  });

  it("keeps the result and the needs when the server can't rank a change", async () => {
    const homes = [shared("A", 1500)];
    const selectShared = server(homes);
    await open([], homes, { selectShared, read: cheaper });
    selectShared.mockRejectedValueOnce(new Error("offline"));
    vi.spyOn(console, "warn").mockImplementation(() => {});

    adjust();

    expect((await screen.findByRole("alert")).textContent).toBe(
      "No pudimos guardar el cambio.",
    );
    expect(ranked()).toHaveLength(1);
    expect(
      JSON.parse(window.localStorage.getItem("encaja:needs:v1") ?? ""),
    ).toEqual(needs);
  });

  it("says so when the server can't answer, and tries again", async () => {
    const homes = [shared("A", 1500)];
    const selectShared = server(homes);
    selectShared.mockRejectedValueOnce(new Error("offline"));
    await open([], homes, { selectShared });

    expect((await screen.findByRole("alert")).textContent).toBe(
      "No pudimos cargar tus opciones.",
    );

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));

    await waitFor(() => expect(ranked()).toHaveLength(1));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
