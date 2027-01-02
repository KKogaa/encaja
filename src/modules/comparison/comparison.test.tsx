import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Facts, Listing } from "@/modules/listings/schema";
import { buyingGroups } from "./picker-homes";
import { compareSaleRows } from "./compare-sale-rows";
import type { SaleFacts } from "@/modules/listings/sale-facts";
import type { Needs, PurchaseNeeds } from "@/modules/needs/schema";
import { assessSales, rankSales } from "@/modules/shortlist/rank-sales";
import { nothingLeftOut } from "@/modules/shortlist/rank-listings";
import type { SaleHome } from "@/modules/shortlist/sale-schema";
import type { RankedListing, SharedHome } from "@/modules/shortlist/schema";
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

  it("groups the wished equipment and keeps a must-have in its own row", () => {
    open(
      [
        home({ parking: true, fridge: true, furnished: true }),
        home({ parking: true, washingMachine: false }),
        home({ parking: true, fridge: true }),
      ],
      {
        ...needs,
        fridge: { priority: "must" },
        furnished: { priority: "nice" },
        washingMachine: { priority: "nice" },
      },
    );
    compare();

    const [fridge] = rows();
    const equipment = rows().at(-1);
    expect(fridge?.[0]).toBe("Refrigeradora (obligatorio)");
    expect(equipment?.[0]).toBe("Equipamiento");
    expect(equipment?.slice(1).toSorted()).toEqual([
      "Amoblado: no indicadoSin lavadora",
      "AmobladoLavadora: no indicado",
      "no indicado",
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

  it("offers Elegir otros in the title band once homes are compared", () => {
    open([home(), home()]);
    const band = () =>
      screen.getByRole("heading", { level: 1 }).closest(".on-band")!;
    const again = { name: "Elegir otros" };

    expect(screen.queryByRole("button", again)).toBeNull();
    compare();
    expect(band().contains(screen.getByRole("button", again))).toBe(true);

    fireEvent.click(screen.getByRole("button", again));
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
  });

  describe("in an account", () => {
    const listings: RankedListing[] = [
      { id: "b", ...home({ district: "Ate" }) },
      { id: "a", ...home() },
    ];
    const sharedHomeItem: SharedHome = {
      id: "extracto/E1",
      facts: home({
        district: "Jesús María",
        rent: { amount: 2100, currency: "PEN" },
      }).facts,
      source: { url: null },
      sharedBy: "Inmobiliaria de Prueba",
      photos: { first: "/fotos/E1/0123456789abcdef", total: 3 },
    };
    const request = vi.fn<Account["compare"]>();

    function openAccount(
      credits: {
        balance: number;
        paid?: string[];
        priceFrom?: number;
      },
      {
        homes = listings,
        extractoUnavailable = false,
      }: { homes?: RankedListing[]; extractoUnavailable?: boolean } = {},
    ) {
      render(
        <Comparison
          account={{
            needs: { status: "saved", needs },
            homes,
            credits: {
              freeRefinements: 0,
              refinementsPerCredit: 0,
              paid: [],
              ...credits,
            },
            extractoUnavailable,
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

    it("shows a shared home's photo beside it in the picker", () => {
      openAccount({ balance: 2 }, { homes: [...listings, sharedHomeItem] });
      const photos = screen
        .getAllByRole("checkbox")
        .map((box) => box.closest("label")!.querySelector("img"));

      expect(photos.map((photo) => photo !== null)).toEqual([
        false,
        false,
        true,
      ]);
    });

    beforeEach(() => {
      request.mockReset();
      request.mockResolvedValue({
        status: "delivered",
        result: compareHomes({ needs, listings, districts, rate }, ["b", "a"]),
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
      expect(headers.map((cell) => cell.textContent)).toEqual([
        "2\u00a0dorm., 60\u00a0m²Tipo por confirmar en Ate",
        "2\u00a0dorm., 60\u00a0m²Tipo por confirmar en Lince",
      ]);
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

    it("says when the homes are now the same one and charges nothing", async () => {
      request.mockResolvedValue({ status: "same_home" });
      openAccount({ balance: 1 });
      pick();
      fireEvent.click(
        screen.getByRole("button", { name: "Comparar (1 crédito)" }),
      );

      expect((await screen.findByRole("alert")).textContent).toBe(
        "Elegiste avisos que son de la misma vivienda. Revisa tu selección. No se cobró nada.",
      );
    });

    it("opens a paid comparison whose homes are now one, with every row", async () => {
      request.mockResolvedValue({
        status: "delivered",
        result: compareHomes({ needs, listings, districts, rate }, ["a"]),
      });
      openAccount({ balance: 0, paid: ["a"] });
      fireEvent.click(screen.getAllByRole("checkbox")[1]!);
      fireEvent.click(screen.getByRole("button", { name: "Comparar" }));

      await screen.findByRole("table");
      expect(request).toHaveBeenCalledWith({ ids: ["a"], pay: false });
      expect(screen.getAllByRole("columnheader")).toHaveLength(1);
      expect(rows()).toContainEqual(["Área", "60 m²"]);
      expect(screen.queryByRole("button", { name: "Ver iguales" })).toBeNull();
    });

    it("still asks for two homes when one alone isn't paid for", () => {
      openAccount({ balance: 2 });
      fireEvent.click(screen.getAllByRole("checkbox")[0]!);
      fireEvent.click(
        screen.getByRole("button", { name: "Comparar (1 crédito)" }),
      );

      expect(request).not.toHaveBeenCalled();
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

    it("lets own and shared homes be picked together and shows who shares them", async () => {
      const homes = [listings[1]!, sharedHomeItem];
      request.mockResolvedValue({
        status: "delivered",
        result: compareHomes({ needs, listings: homes, districts, rate }, [
          "a",
          "extracto/E1",
        ]),
      });
      openAccount({ balance: 2 }, { homes });

      expect(
        screen.getByText("Compartido por Inmobiliaria de Prueba"),
      ).toBeTruthy();
      pick();
      fireEvent.click(
        screen.getByRole("button", { name: "Comparar (1 crédito)" }),
      );

      const photo = await screen.findByRole("img", {
        name: "Foto del aviso, Jesús María",
      });
      expect(photo.getAttribute("srcset")).toContain(
        "/fotos/E1/0123456789abcdef/",
      );
      const headers = screen.getAllByRole("columnheader");
      expect(headers[0]?.querySelector("svg[aria-hidden]")).toBeTruthy();
      expect(headers[1]?.querySelector("svg[aria-hidden]")).toBeTruthy();

      fireEvent.error(photo);
      expect(screen.queryByRole("img")).toBeNull();
      expect(headers[1]?.querySelector("svg[aria-hidden]")).toBeTruthy();
    });

    it("names a gone home, drops it from the selection and says nothing was charged", async () => {
      const homes = [listings[1]!, sharedHomeItem];
      request.mockResolvedValue({
        status: "homes_gone",
        ids: ["extracto/E1"],
      });
      openAccount({ balance: 2 }, { homes });
      pick();
      fireEvent.click(
        screen.getByRole("button", { name: "Comparar (1 crédito)" }),
      );

      expect((await screen.findByRole("alert")).textContent).toBe(
        "Ya no se puede comparar: Tipo por confirmar, 2\u00a0dormitorios, 60\u00a0m² · Jesús María · S/ 2,100. No se cobró nada.",
      );
      expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    });

    it("keeps the gone-home notice visible when no homes remain", async () => {
      const otherShared: SharedHome = {
        ...sharedHomeItem,
        id: "extracto/E2",
        facts: home({
          district: "Lince",
          rent: { amount: 1900, currency: "PEN" },
        }).facts,
      };
      request.mockResolvedValue({
        status: "homes_gone",
        ids: ["extracto/E1", "extracto/E2"],
      });
      openAccount({ balance: 2 }, { homes: [sharedHomeItem, otherShared] });
      pick();
      fireEvent.click(
        screen.getByRole("button", { name: "Comparar (1 crédito)" }),
      );

      expect((await screen.findByRole("alert")).textContent).toBe(
        "Ya no se pueden comparar: Tipo por confirmar, 2\u00a0dormitorios, 60\u00a0m² · Jesús María · S/ 2,100, Tipo por confirmar, 2\u00a0dormitorios, 60\u00a0m² · Lince · S/ 1,900. No se cobró nada.",
      );
      expect(screen.getByText("Aún no tienes avisos.")).toBeTruthy();
    });

    it("shows homes_unavailable and lets the renter try again", async () => {
      const homes = [listings[1]!, sharedHomeItem];
      request.mockResolvedValueOnce({ status: "homes_unavailable" });
      openAccount({ balance: 2 }, { homes, extractoUnavailable: true });
      expect(screen.getByRole("alert").textContent).toBe(
        "No pudimos cargar todos los avisos compartidos. Vuelve a intentarlo en unos minutos.",
      );
      pick();
      fireEvent.click(
        screen.getByRole("button", { name: "Comparar (1 crédito)" }),
      );

      await waitFor(() =>
        expect(screen.getAllByRole("alert")[1]?.textContent).toBe(
          "No pudimos cargar todos los avisos compartidos. Vuelve a intentarlo en unos minutos. No se cobró nada.",
        ),
      );
      expect(
        screen.getByRole("button", { name: "Comparar (1 crédito)" }),
      ).toHaveProperty("disabled", false);
    });
  });

  describe("signed out with shared homes", () => {
    const sharedOption: SharedHome = {
      id: "extracto/S1",
      facts: home({
        district: "Lince",
        rent: { amount: 1900, currency: "PEN" },
      }).facts,
      source: { url: null },
      sharedBy: "Inmobiliaria de Prueba",
    };

    it("shows its address, and none stated for the saved one", async () => {
      window.localStorage.clear();
      window.localStorage.setItem("encaja:needs:v1", JSON.stringify(needs));
      window.localStorage.setItem(
        "encaja:listings:v1",
        JSON.stringify([home()]),
      );
      const selectShared = vi.fn(async () => ({
        homes: [{ ...sharedOption, address: "Av. Inventada 123" }],
        leftOut: nothingLeftOut,
        extractoUnavailable: false,
      }));
      render(
        <Comparison
          selectShared={selectShared}
          districts={districts}
          rate={rate}
        />,
      );
      await screen.findByText("Compartido por Inmobiliaria de Prueba");
      compare();

      expect(rows().find(([label]) => label === "Dirección")).toEqual(
        expect.arrayContaining([
          expect.stringMatching(/^Av\. Inventada 123Abrir en Google Maps/),
          "no indicado",
        ]),
      );
      expect(screen.getAllByRole("link", { name: /Google Maps/ })).toHaveLength(
        1,
      );
    });

    it("offers shared homes from options alongside own listings", async () => {
      window.localStorage.setItem("encaja:needs:v1", JSON.stringify(needs));
      window.localStorage.setItem(
        "encaja:listings:v1",
        JSON.stringify([home()]),
      );
      const selectShared = vi.fn(async () => ({
        homes: [sharedOption],
        leftOut: nothingLeftOut,
        extractoUnavailable: false,
      }));

      render(
        <Comparison
          selectShared={selectShared}
          districts={districts}
          rate={rate}
        />,
      );

      expect(
        await screen.findByText("Compartido por Inmobiliaria de Prueba"),
      ).toBeTruthy();
      expect(selectShared).toHaveBeenCalledExactlyOnceWith(needs);
      expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    });

    it("still offers own listings when loading shared homes fails", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      window.localStorage.setItem("encaja:needs:v1", JSON.stringify(needs));
      window.localStorage.setItem(
        "encaja:listings:v1",
        JSON.stringify([home()]),
      );
      const selectShared = vi.fn(async () => {
        throw new Error("offline");
      });

      render(
        <Comparison
          selectShared={selectShared}
          districts={districts}
          rate={rate}
        />,
      );

      expect((await screen.findByRole("alert")).textContent).toBe(
        "No pudimos cargar todos los avisos compartidos. Vuelve a intentarlo en unos minutos.",
      );
      expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    });
  });

  describe("with a room among the homes", () => {
    const room = home({
      homeKind: "private_room",
      bedrooms: null,
      bathroom: "shared",
      billsIncluded: "all",
      furnished: true,
      minimumStayMonths: 6,
      currentHousemates: 2,
      maxOccupants: 3,
      tenantPreference: "solo mujeres",
    });
    const either: Needs = {
      budget: needs.budget,
      districts: needs.districts,
      homeKind: "either",
    };
    const wholeHome = home({ homeKind: "whole_home", petsAllowed: true });

    it("compares the facts of a room and says whose condition it is", () => {
      open([wholeHome, room], either);
      compare();

      expect(rows()).toEqual([
        ["Costo al mes", "S/ 2,000", "S/ 2,000"],
        ["Dormitorios", "no aplica", "2"],
        ["Servicios incluidos", "Sí", "no indicado"],
        ["Baño", "Compartido", "no aplica"],
        ["Amoblado", "Sí", "no indicado"],
        ["Mascotas", "no indicado", "Sí"],
        ["Estadía mínima", "6 meses", "no indicado"],
        ["Personas en el depa", "2 (máximo 3)", "no aplica"],
        ["A quién se alquila", "El aviso pide: solo mujeres", "no indicado"],
      ]);
    });

    it("reads no indicado for what a room does not state", () => {
      open(
        [home({ homeKind: "shared_unclear", bedrooms: null }), room],
        either,
      );
      compare();

      expect(rows()).toContainEqual(["Baño", "Compartido", "no indicado"]);
      expect(rows()).toContainEqual([
        "Personas en el depa",
        "2 (máximo 3)",
        "no indicado",
      ]);
    });

    it("says when the advertiser rents to anyone", () => {
      open(
        [
          home({ homeKind: "private_room", tenantPreference: "indistinto" }),
          room,
        ],
        either,
      );
      compare();

      expect(rows()).toContainEqual([
        "A quién se alquila",
        "El aviso pide: solo mujeres",
        "Indistinto",
      ]);
    });

    it("does not repeat a fact that a need already compares", () => {
      open([wholeHome, room], {
        ...either,
        furnished: { priority: "must" },
        petsAllowed: { priority: "nice" },
      });
      compare();

      const labels = rows().map(([label]) => label);
      expect(labels).toContain("Amoblado (obligatorio)");
      expect(labels).not.toContain("Amoblado");
      expect(labels.filter((label) => label === "Mascotas")).toHaveLength(1);
    });

    it("keeps equipment rows separate from room rows when equipment is needed", () => {
      open([wholeHome, room], {
        ...either,
        fridge: { priority: "must" },
        furnished: { priority: "nice" },
        washingMachine: { priority: "nice" },
      });
      compare();

      const labels = rows().map(([label]) => label);
      expect(labels).toContain("Refrigeradora (obligatorio)");
      expect(labels).toContain("Equipamiento");
      expect(labels).not.toContain("Amoblado");
      expect(labels).not.toContain("Refrigeradora");
      expect(labels).not.toContain("Lavadora");
    });

    it("leaves the facts of a room out when every home is whole", () => {
      open([wholeHome, home({ bathroom: "shared" })], either);
      compare();
      fireEvent.click(screen.getByRole("button", { name: "Ver iguales" }));

      const labels = rows().map(([label]) => label);
      expect(labels).not.toContain("Baño");
      expect(labels).not.toContain("A quién se alquila");
    });
  });

  it("shows kind over district and no aplica for room bedrooms", async () => {
    const room = {
      id: "r1",
      facts: {
        ...nothingStated,
        homeKind: "private_room" as const,
        rent: { amount: 950, currency: "PEN" as const },
        maintenance: "included" as const,
        district: "San Isidro",
      },
      providedByRenter: [],
      source: {
        kind: "pasted" as const,
        permission: "none" as const,
        url: null,
      },
    };
    const whole = {
      id: "w1",
      facts: {
        ...nothingStated,
        homeKind: "whole_home" as const,
        rent: { amount: 2350, currency: "PEN" as const },
        maintenance: "included" as const,
        bedrooms: 1,
        district: "Jesús María",
      },
      providedByRenter: [],
      source: {
        kind: "pasted" as const,
        permission: "none" as const,
        url: null,
      },
    };
    window.localStorage.setItem(
      "encaja:needs:v1",
      JSON.stringify({ ...needs, homeKind: "either" }),
    );
    window.localStorage.setItem(
      "encaja:listings:v1",
      JSON.stringify([room, whole]),
    );

    render(<Comparison districts={districts} rate={rate} />);
    const boxes = await screen.findAllByRole("checkbox");
    fireEvent.click(boxes[0]!);
    fireEvent.click(boxes[1]!);
    fireEvent.click(screen.getByRole("button", { name: "Comparar" }));

    const headers = await screen.findAllByRole("columnheader");
    expect(headers.map((h) => h.textContent)).toEqual([
      "1\u00a0dorm.Depa en Jesús María",
      "Habitación privadaSan Isidro",
    ]);
    expect(rows()).toContainEqual([
      "Dormitorios (obligatorio)",
      "1No cumple",
      "no aplica",
    ]);
  });
});

const buying: PurchaseNeeds = {
  operation: "buy",
  budget: { maxTotal: 150000, currency: "USD", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};

function saleHome(code: string, facts: Partial<SaleFacts> = {}): SaleHome {
  return {
    id: `extracto-sales/${code}`,
    facts: {
      propertyType: "apartment",
      salePrice: { amount: 142000, currency: "USD" },
      maintenance: { amount: 320, currency: "PEN" },
      areaM2: 78,
      builtAreaM2: null,
      ageYears: 12,
      saleCondition: "resale",
      bedrooms: 3,
      district: "Lince",
      balcony: null,
      parking: true,
      petsAllowed: null,
      furnished: null,
      address: null,
      ...facts,
    },
    source: { url: null },
    sharedBy: "Inmobiliaria de Prueba",
  };
}

const forSale = [
  saleHome("S1"),
  saleHome("S2", {
    salePrice: { amount: 98000, currency: "USD" },
    maintenance: null,
    areaM2: null,
    builtAreaM2: 70,
    ageYears: null,
    saleCondition: "new",
  }),
];

function sales(homes: SaleHome[] = forSale) {
  return rankSales({ needs: buying, listings: homes, districts, rate });
}

function rankedSales() {
  const { result } = sales();
  if (result.status !== "ranked") throw new Error("nothing ranked");
  return result.matches;
}

function openBuying(listings: Listing[] = []) {
  window.localStorage.setItem("encaja:needs:v1", JSON.stringify(buying));
  window.localStorage.setItem("encaja:listings:v1", JSON.stringify(listings));
  const selectSales = vi
    .fn()
    .mockResolvedValue({ sales: sales(), salesUnavailable: false });
  render(
    <Comparison districts={districts} rate={rate} selectSales={selectSales} />,
  );
}

const box = (name: RegExp) => screen.getByRole("checkbox", { name });

describe("Comparison with saved homes", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.scrollTo = vi.fn();
  });

  const shared = (code: string, amount: number): SharedHome => ({
    ...home({ rent: { amount, currency: "PEN" } }),
    id: `extracto/${code}`,
    sharedBy: "Inmobiliaria de Prueba",
  });

  function saveInStorage(id: string, kind: string) {
    const key = "encaja:saved-homes:v1";
    const stored = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    stored.push({
      id,
      kind,
      district: "lince",
      savedAt: "2026-12-12T12:00:00.000Z",
      price: null,
    });
    window.localStorage.setItem(key, JSON.stringify(stored));
  }

  const headings = () =>
    screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);

  it("puts an account's saved homes first and says what can't be compared", () => {
    render(
      <Comparison
        districts={districts}
        rate={rate}
        account={{
          needs: { status: "saved", needs },
          homes: [shared("E1", 2000), shared("E2", 2100)],
          savedIds: [
            "extracto/E2",
            "extracto-sales/S1",
            "extracto-projects/P1",
          ],
          credits: {
            balance: 3,
            paid: [],
            freeRefinements: 0,
            refinementsPerCredit: 5,
          },
          extractoUnavailable: false,
          compare: vi.fn(),
        }}
      />,
    );

    expect(headings()).toEqual(["Guardados en alquiler", "Otras opciones"]);
    screen.getByText("Los proyectos guardados no se comparan.");
    screen.getByText(/en venta se comparan en una búsqueda para comprar/);
  });

  it("offers this browser's saved rentals while signed out", async () => {
    saveInStorage("extracto/E9", "home");
    window.localStorage.setItem("encaja:needs:v1", JSON.stringify(needs));
    const readSaved = vi.fn().mockResolvedValue([
      {
        status: "live",
        kind: "home",
        id: "extracto/E9",
        home: shared("E9", 2400),
      },
    ]);
    render(
      <Comparison
        districts={districts}
        rate={rate}
        selectShared={vi.fn().mockResolvedValue({
          homes: [shared("E1", 2000)],
          extractoUnavailable: false,
        })}
        readSaved={readSaved}
      />,
    );

    await screen.findByRole("heading", { name: "Guardados en alquiler" });
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    compare();
    expect(screen.getByRole("table").textContent).toContain("2,400");
    expect(readSaved).toHaveBeenCalledWith(needs, [
      {
        id: "extracto/E9",
        kind: "home",
        district: "lince",
        savedAt: "2026-12-12T12:00:00.000Z",
      },
    ]);
  });

  it("offers this browser's saved sales and rentals to a search to buy", async () => {
    saveInStorage("extracto-sales/S9", "sale");
    saveInStorage("extracto/E9", "home");
    window.localStorage.setItem("encaja:needs:v1", JSON.stringify(buying));
    render(
      <Comparison
        districts={districts}
        rate={rate}
        selectSales={vi
          .fn()
          .mockResolvedValue({ sales: sales(), salesUnavailable: false })}
        readSaved={vi.fn().mockResolvedValue([
          {
            status: "live",
            kind: "sale",
            id: "extracto-sales/S9",
            home: saleHome("S9"),
          },
          {
            status: "live",
            kind: "home",
            id: "extracto/E9",
            home: shared("E9", 2400),
          },
        ])}
      />,
    );

    await screen.findByRole("heading", { name: "Guardados en venta" });
    expect(headings()).toEqual([
      "Guardados en venta",
      "Guardados en alquiler",
      "Otras opciones en venta",
    ]);

    fireEvent.click(screen.getAllByRole("checkbox")[0]!);

    expect(screen.getAllByText(/No se comparan con una venta/)).toHaveLength(1);
  });
});

describe("Comparison with a search to buy", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.scrollTo = vi.fn();
  });

  it("offers five homes to compare when more fit", async () => {
    const listings = Array.from({ length: 8 }, (_, n) => saleHome(`S${n}`));
    const selectSales = vi.fn().mockResolvedValue({
      sales: rankSales({
        needs: buying,
        listings,
        districts,
        rate,
        limit: 20,
      }),
      salesUnavailable: false,
    });
    window.localStorage.setItem("encaja:needs:v1", JSON.stringify(buying));
    render(
      <Comparison
        districts={districts}
        rate={rate}
        selectSales={selectSales}
      />,
    );

    expect(await screen.findAllByRole("checkbox")).toHaveLength(5);
  });

  it("links shared homes for sale to Google Maps", async () => {
    const coordinates = {
      latitude: -12.000001,
      longitude: -77.000002,
      approximate: true,
    };
    const selectSales = vi.fn().mockResolvedValue({
      sales: sales([
        saleHome("S1", { address: "Av. Inventada 123" }),
        { ...forSale[1]!, coordinates },
      ]),
      salesUnavailable: false,
    });
    window.localStorage.setItem("encaja:needs:v1", JSON.stringify(buying));
    render(
      <Comparison
        districts={districts}
        rate={rate}
        selectSales={selectSales}
      />,
    );
    fireEvent.click(await screen.findByRole("checkbox", { name: /142,000/ }));
    fireEvent.click(box(/98,000/));
    fireEvent.click(screen.getByRole("button", { name: "Comparar" }));

    expect(rows().find(([label]) => label === "Dirección")).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^Av\. Inventada 123Abrir en Google Maps,/),
        expect.stringMatching(
          /^no indicadoAbrir en Google Maps \(aprox\.lugar aproximado\),/,
        ),
      ]),
    );
    expect(screen.getAllByRole("link", { name: /Google Maps/ })).toHaveLength(
      2,
    );
  });

  it("compares homes for sale by total price, area, age and maintenance", async () => {
    openBuying();
    fireEvent.click(await screen.findByRole("checkbox", { name: /142,000/ }));
    fireEvent.click(box(/98,000/));
    fireEvent.click(screen.getByRole("button", { name: "Comparar" }));

    expect(screen.getByText("En venta")).toBeTruthy();
    expect(rows()).toEqual([
      ["Precio total", "US$ 142,000", "US$ 98,000"],
      ["Precio por m²", "US$ 1,821área total", "US$ 1,400área construida"],
      ["Mantenimiento al mes", "S/ 320", "no indicado"],
      ["Área total", "78 m²", "no indicado"],
      ["Área construida", "no indicado", "70 m²"],
      ["Antigüedad", "12 años", "De estreno"],
      ["Dirección", "no indicado", "no indicado"],
    ]);
    expect(
      screen.getByText(
        "Los precios no incluyen alcabala ni gastos notariales.",
      ),
    ).toBeTruthy();
  });

  it("puts the area verdict on the area that was judged", async () => {
    const needs: PurchaseNeeds = {
      ...buying,
      areaM2: { min: 80, priority: "must" },
    };
    const { homes } = assessSales({
      needs,
      listings: [
        saleHome("B1", { areaM2: null, builtAreaM2: 70, bedrooms: 0 }),
        saleHome("B2", { areaM2: 90 }),
      ],
      districts,
      rate,
    });
    const { rows: table } = compareSaleRows(needs, homes);
    const cells = (label: string) =>
      table
        .find((row) => row.label.startsWith(label))
        ?.cells.map(({ value, broken }) => [value, broken]);

    expect(cells("Área construida")).toContainEqual(["70 m²", true]);
    expect(cells("Área total")).toContainEqual(["no indicado", false]);
  });

  it("keeps sales and saved rentals in groups that cannot be mixed", async () => {
    openBuying([home(), home({ district: "Ate" })]);
    fireEvent.click(await screen.findByRole("checkbox", { name: /142,000/ }));

    expect(box(/Lince · S\/ 2,000 al mes/)).toHaveProperty("disabled", true);
    expect(screen.getByRole("status").textContent).toBe(
      "No se comparan con una venta. Para elegirlos, quita los que están en venta.",
    );

    fireEvent.click(box(/142,000/));
    fireEvent.click(box(/Lince · S\/ 2,000 al mes/));

    expect(box(/142,000/)).toHaveProperty("disabled", true);
    expect(box(/Ate · S\/ 2,000 al mes/)).toHaveProperty("disabled", false);
    expect(screen.getByRole("status").textContent).toBe(
      "No se comparan con un alquiler. Para elegirlos, quita los que están en alquiler.",
    );
  });

  it("lists a saved sale advert under En venta as added by the renter", () => {
    const { homes } = assessSales({
      needs: buying,
      listings: [{ ...saleHome("S1"), id: "sale-1", sharedBy: undefined }],
      districts,
      rate,
    });

    const [group] = buyingGroups(homes, [], []);

    expect(group).toMatchObject({
      heading: "En venta",
      homes: [{ id: "sale-1", detail: "Agregado por ti" }],
    });
  });

  it("compares saved rentals without judging their rent", async () => {
    openBuying([home(), home({ district: "Ate" })]);
    fireEvent.click(
      await screen.findByRole("checkbox", { name: /Lince · S\/ 2,000 al mes/ }),
    );
    fireEvent.click(box(/Ate · S\/ 2,000 al mes/));
    fireEvent.click(screen.getByRole("button", { name: "Comparar" }));

    expect(rows()).toContainEqual([
      "Distrito (obligatorio)",
      "Cumple",
      "No cumple",
    ]);
    expect(rows()).toContainEqual(["Costo al mes", "US$ 575", "US$ 575"]);
    expect(screen.queryByText("En venta")).toBeNull();
  });

  it("says nothing was charged when the server finds a mix", async () => {
    const compare = vi.fn().mockResolvedValue({ status: "mixed" });
    render(
      <Comparison
        districts={districts}
        rate={rate}
        account={{
          needs: { status: "saved", needs: buying },
          homes: [],
          sales: { rate: "not_needed", homes: rankedSales() },
          credits: {
            balance: 2,
            paid: [],
            freeRefinements: 0,
            refinementsPerCredit: 0,
          },
          extractoUnavailable: false,
          compare,
        }}
      />,
    );
    fireEvent.click(box(/142,000/));
    fireEvent.click(box(/98,000/));
    fireEvent.click(
      screen.getByRole("button", { name: "Comparar (1 crédito)" }),
    );

    expect((await screen.findByRole("alert")).textContent).toBe(
      "No se puede comparar una venta con un alquiler. Elige solo ventas o solo alquileres. No se cobró nada.",
    );
  });
});
