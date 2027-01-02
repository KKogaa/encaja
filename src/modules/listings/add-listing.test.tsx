import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AddListing, type AccountListings } from "./add-listing";
import { nothingStated } from "./correct-facts";
import type { PastedReading } from "./reading";
import { nothingStatedForSale, type SaleListing } from "./sale-listing";
import type { Listing } from "./schema";

const listing: Listing = {
  facts: {
    ...nothingStated,
    rent: { amount: 2500, currency: "PEN" },
    maintenance: null,
    areaM2: null,
    bedrooms: 2,
    district: "Miraflores",
  },
  providedByRenter: [],
  source: {
    kind: "pasted",
    permission: "none",
    url: "https://portal.example/12",
  },
};
const read = vi.fn<(text: string) => Promise<PastedReading>>();

const districts = ["Lince", "Miraflores"];

type Account = Omit<AccountListings, "correct" | "merge" | "sales"> &
  Partial<Pick<AccountListings, "correct" | "merge" | "sales">>;

function open(account?: Account) {
  return render(
    <AddListing
      account={
        account && {
          correct: async () => true,
          merge: async () => true,
          sales: {
            listings: [],
            save: async () => {},
            correct: async () => true,
          },
          ...account,
        }
      }
      reader={{ read, maxTextLength: 200 }}
      districts={districts}
    />,
  );
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function typeRequired() {
  fill("Moneda del alquiler", "PEN");
  fill("Alquiler al mes", "2,200");
  fill("Distrito", "Lince");
}

function stored(): Listing[] {
  return JSON.parse(window.localStorage.getItem("encaja:listings:v1") ?? "[]");
}

function box() {
  return screen.getByRole("textbox");
}

function click(name: string | RegExp) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function paste(text: string) {
  fireEvent.change(box(), { target: { value: text } });
  click("Continuar");
}

function facts() {
  return screen
    .getAllByRole("term")
    .map((term) => `${term.textContent}: ${term.nextSibling?.textContent}`);
}

function savedTitles() {
  return within(screen.getByRole("region", { name: "Tus avisos" }))
    .getAllByRole("listitem")
    .map((item) => item.querySelector("summary")?.textContent);
}

describe("AddListing", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    read.mockReset();
    read.mockResolvedValue({ status: "read", listing });
    window.localStorage.clear();
  });

  it("shows missing facts first, then the ones it read", async () => {
    open();
    paste("Depa en Miraflores");
    await screen.findByText("Revisa y guarda.");

    expect(facts()).toEqual([
      "Mantenimiento: no indicado",
      "Área: no indicado",
      "Balcón, estacionamiento, mascotas, equipamiento: no indicado",
      "Alquiler al mes: S/ 2,500",
      "Dormitorios: 2",
      "Distrito: Miraflores",
    ]);
    expect(
      screen.getByRole("link", { name: "Ver aviso original" }),
    ).toHaveProperty("href", "https://portal.example/12");
  });

  it("says when a price has no currency", async () => {
    const rent = { amount: 2500, currency: null };
    read.mockResolvedValue({
      status: "read",
      listing: { ...listing, facts: { ...listing.facts, rent } },
    });
    open();
    paste("Depa a 2500");
    await screen.findByText("Revisa y guarda.");

    expect(facts()[0]).toBe("Alquiler al mes: 2,500 (moneda no indicada)");
  });

  it("saves in the browser without the text, and keeps it after a reload", async () => {
    const first = open();
    paste("Depa en Miraflores, llamar a Ana");
    await screen.findByText("Revisa y guarda.");
    expect(window.localStorage.length).toBe(0);
    click("Guardar");

    expect(screen.getByRole("status").textContent).toBe("Guardado.");
    expect(box()).toHaveProperty("value", "");
    expect(window.localStorage.getItem("encaja:listings:v1")).not.toContain(
      "Ana",
    );
    first.unmount();
    open();
    expect(savedTitles()).toEqual([
      "Tipo por confirmar, 2\u00a0dormitorios · Miraflores · S/ 2,500",
    ]);
  });

  it.each([
    ["link_only", "No abrimos enlaces"],
    ["not_a_rental", "no parece un aviso de vivienda en alquiler o venta"],
    ["no_facts", "falta el precio"],
  ] as const)(
    "explains %s, saves nothing and keeps the text",
    async (reason, message) => {
      read.mockResolvedValue({ status: "rejected", reason });
      open();
      paste("https://portal.example/12");

      expect((await screen.findByRole("alert")).textContent).toContain(message);
      expect(box()).toHaveProperty("value", "https://portal.example/12");
      expect(window.localStorage.length).toBe(0);
    },
  );

  it("says when it could not read", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    read.mockRejectedValue(new Error("down"));
    open();
    paste("Depa");

    expect((await screen.findByRole("alert")).textContent).toContain(
      "No pudimos leerlo",
    );
  });

  it("does not cut or send a text that is too long", () => {
    open();
    paste("a".repeat(201));

    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("muy largo");
    expect(box().getAttribute("aria-invalid")).toBe("true");
    expect(box().getAttribute("aria-describedby")).toContain(alert.id);
    expect(read).not.toHaveBeenCalled();
  });

  it("goes back to the pasted text", async () => {
    open();
    paste("Depa en Miraflores");
    await screen.findByText("Revisa y guarda.");
    click("Cambiar el texto");

    expect(box()).toHaveProperty("value", "Depa en Miraflores");
  });

  it("saves in the account when signed in", async () => {
    const save = vi.fn(async () => {});
    open({ listings: [], save });
    paste("Depa en Miraflores");
    await screen.findByText("Revisa y guarda.");
    click("Guardar");

    expect(await screen.findByText("Guardado.")).toBeDefined();
    expect(save).toHaveBeenCalledExactlyOnceWith([listing]);
    expect(window.localStorage.length).toBe(0);
  });

  it("keeps the facts on screen when the account cannot save", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    open({ listings: [], save: vi.fn().mockRejectedValue(new Error("down")) });
    paste("Depa en Miraflores");
    await screen.findByText("Revisa y guarda.");
    click("Guardar");

    expect((await screen.findByRole("alert")).textContent).toContain(
      "No pudimos guardar",
    );
    expect(facts()).toHaveLength(6);
  });

  it("also moves a listing that another tab saved later", async () => {
    const store = (listings: Listing[]) =>
      window.localStorage.setItem(
        "encaja:listings:v1",
        JSON.stringify(listings),
      );
    const save = vi.fn(async () => {});
    store([listing]);
    open({ listings: [], save });
    store([listing, listing]);
    click(/Pasar a tu cuenta/);

    expect(await screen.findByText("Guardado.")).toBeDefined();
    expect(save).toHaveBeenCalledExactlyOnceWith([listing, listing]);
  });

  it("moves each visit answer with its listing", async () => {
    window.localStorage.setItem(
      "encaja:listings:v1",
      JSON.stringify([listing, listing]),
    );
    const visit = { wouldVisit: true, reason: "Cerca" };
    window.localStorage.setItem(
      "encaja:visits:v1",
      JSON.stringify({ "1": visit }),
    );
    const save = vi.fn(async () => {});
    open({ listings: [], save });
    click(/Pasar a tu cuenta/);

    expect(await screen.findByText("Guardado.")).toBeDefined();
    expect(save).toHaveBeenCalledExactlyOnceWith([
      listing,
      { ...listing, visit },
    ]);
    expect(window.localStorage.length).toBe(0);
  });

  it("moves the browser's listings to the account when asked", async () => {
    window.localStorage.setItem(
      "encaja:listings:v1",
      JSON.stringify([listing]),
    );
    const save = vi.fn(async () => {});
    open({ listings: [], save });
    click(/Pasar a tu cuenta/);

    expect(await screen.findByText("Guardado.")).toBeDefined();
    expect(save).toHaveBeenCalledExactlyOnceWith([listing]);
    expect(window.localStorage.length).toBe(0);
    expect(
      screen.queryByRole("button", { name: /Pasar a tu cuenta/ }),
    ).toBeNull();
  });

  it("saves a listing typed by hand, leaving the rest unknown", () => {
    open();
    click(/Llénalo a mano/);
    typeRequired();
    click("Guardar");

    expect(screen.getByRole("status").textContent).toBe("Guardado.");
    expect(savedTitles()).toEqual(["Tipo por confirmar en Lince · S/ 2,200"]);
    expect(screen.queryByText(/Corregido por ti/)).toBeNull();
    expect(stored()).toEqual([
      {
        facts: {
          ...nothingStated,
          rent: { amount: 2200, currency: "PEN" },
          district: "Lince",
        },
        providedByRenter: ["rent", "district"],
        source: { kind: "manual", permission: "none", url: null },
      },
    ]);
  });

  it.each([
    ["Alquiler al mes", "-100", "El alquiler debe ser"],
    ["Alquiler al mes", "0", "El alquiler debe ser"],
    ["Alquiler al mes", "2,5", "El alquiler debe ser"],
    ["Área (m²)", "-40", "El área debe ser"],
    ["Mantenimiento", "-1", "El mantenimiento debe ser"],
    ["Dormitorios", "1.5", "número entero"],
    ["Alquiler al mes", "", "Falta el alquiler"],
    ["Moneda del alquiler", "", "Falta el alquiler y su moneda"],
    ["Distrito", "", "Falta el distrito"],
  ])("refuses %s as '%s' with a reason", (label, value, reason) => {
    open();
    click(/Llénalo a mano/);
    typeRequired();
    fill(label, value);
    click("Guardar");

    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain(reason);
    const input = screen.getByLabelText(label);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe(alert.id);
    expect(input).toHaveProperty("value", value);
    expect(window.localStorage.length).toBe(0);
  });

  it("corrects a fact before saving and names it", async () => {
    open();
    paste("Depa en Miraflores");
    await screen.findByText("Revisa y guarda.");
    click("Corregir datos");
    fill("Área (m²)", "70");
    click("Listo");

    expect(facts()).toContain("Área: 70 m²");
    expect(screen.getByText("Corregido por ti: área.")).toBeDefined();
    click("Guardar");
    expect(stored()[0]?.providedByRenter).toEqual(["areaM2"]);
    expect(stored()[0]?.source.kind).toBe("pasted");
  });

  it("sets, changes and clears whether a home has a feature", () => {
    const parking = { ...listing.facts, parking: true, petsAllowed: true };
    window.localStorage.setItem(
      "encaja:listings:v1",
      JSON.stringify([{ ...listing, facts: parking }]),
    );
    open();
    click("Corregir datos");
    expect(screen.getByLabelText("Balcón")).toHaveProperty("value", "");
    expect(screen.getByLabelText("Mascotas")).toHaveProperty("value", "yes");
    fill("Balcón", "yes");
    fill("Mascotas", "no");
    fill("Estacionamiento", "");
    fill("Refrigeradora", "yes");
    fill("Lavadora", "no");
    click("Guardar");

    expect(facts().slice(-4)).toEqual([
      "Balcón: Sí",
      "Mascotas: No",
      "Equipamiento: RefrigeradoraSin lavadora",
      "Estacionamiento, amoblado: no indicado",
    ]);
    expect(
      screen.getByText(
        "Corregido por ti: balcón, estacionamiento, mascotas, refrigeradora, lavadora.",
      ),
    ).toBeDefined();
  });

  it("corrects a listing saved before features were read", () => {
    const { rent, maintenance, areaM2, bedrooms, district } = listing.facts;
    const older = {
      ...listing,
      facts: { rent, maintenance, areaM2, bedrooms, district },
    };
    window.localStorage.setItem("encaja:listings:v1", JSON.stringify([older]));
    open();
    expect(facts().at(-1)).toBe(
      "Balcón, estacionamiento, mascotas, equipamiento: no indicado",
    );
    click("Corregir datos");
    fill("Dormitorios", "3");
    click("Guardar");

    expect(screen.getByText("Corregido por ti: dormitorios.")).toBeDefined();
    expect(stored()[0]?.facts).toEqual({ ...listing.facts, bedrooms: 3 });
  });

  it("corrects a listing saved before facts were marked", () => {
    const older = { facts: listing.facts, source: listing.source };
    window.localStorage.setItem("encaja:listings:v1", JSON.stringify([older]));
    open();
    click("Corregir datos");
    fill("Alquiler al mes", "2400");
    click("Guardar");

    expect(savedTitles()).toEqual([
      "Tipo por confirmar, 2\u00a0dormitorios · Miraflores · S/ 2,400",
    ]);
    expect(screen.getByText("Corregido por ti: alquiler.")).toBeDefined();
    expect(stored()[0]?.providedByRenter).toEqual(["rent"]);
  });

  it("does not overwrite a listing that another tab changed", () => {
    window.localStorage.setItem(
      "encaja:listings:v1",
      JSON.stringify([listing]),
    );
    open();
    click("Corregir datos");
    window.localStorage.clear();
    fill("Alquiler al mes", "2400");
    click("Guardar");

    expect(screen.getByRole("alert").textContent).toContain(
      "cambió en otra pestaña",
    );
    expect(window.localStorage.length).toBe(0);
    expect(screen.queryByText("Corregir datos")).toBeNull();
  });

  it("can correct again after another tab changed the listing", () => {
    const store = (value: Listing) =>
      window.localStorage.setItem(
        "encaja:listings:v1",
        JSON.stringify([value]),
      );
    store(listing);
    open();
    click("Corregir datos");
    store({ ...listing, facts: { ...listing.facts, areaM2: 70 } });
    fill("Dormitorios", "3");
    click("Guardar");
    click("Corregir datos");
    fill("Dormitorios", "3");
    click("Guardar");

    expect(stored()[0]?.facts).toMatchObject({ areaM2: 70, bedrooms: 3 });
  });

  it("corrects a listing in the account", async () => {
    const correct = vi.fn(async () => true);
    const save = vi.fn(async () => {});
    open({ listings: [{ ...listing, id: "a1" }], save, correct });
    click("Corregir datos");
    fill("Dormitorios", "3");
    click("Guardar");

    expect(await screen.findByText("Guardado.")).toBeDefined();
    expect(correct).toHaveBeenCalledExactlyOnceWith({
      id: "a1",
      before: listing.facts,
      facts: { ...listing.facts, bedrooms: 3 },
    });
  });

  it("says when the account listing changed elsewhere", async () => {
    const save = vi.fn(async () => {});
    open({
      listings: [{ ...listing, id: "a1" }],
      save,
      correct: async () => false,
    });
    click("Corregir datos");
    fill("Dormitorios", "3");
    click("Guardar");

    expect(await screen.findByText(/cambió en otra pestaña/)).toBeDefined();
  });

  it("shows a busy disabled button while saving a correction", async () => {
    let finish!: (saved: boolean) => void;
    const correct = () =>
      new Promise<boolean>((resolve) => {
        finish = resolve;
      });
    open({
      listings: [{ ...listing, id: "a1" }],
      save: async () => {},
      correct,
    });
    click("Corregir datos");
    fill("Dormitorios", "3");
    click("Guardar");

    const busy = screen.getByRole("button", { name: "Guardando…" });
    expect(busy).toHaveProperty("disabled", true);
    finish(true);
    expect(await screen.findByText("Guardado.")).toBeDefined();
  });
});

describe("AddListing with a likely duplicate", () => {
  const first: Listing = {
    ...listing,
    facts: { ...listing.facts, areaM2: 70 },
  };
  const second: Listing = {
    ...first,
    facts: {
      ...first.facts,
      rent: { amount: 2600, currency: "PEN" },
      maintenance: "included",
    },
    source: { ...first.source, url: null },
  };
  const question = "¿Es el mismo que ya guardaste?";
  const visits = JSON.stringify({ "0": { wouldVisit: true, reason: "" } });

  function store(...values: Listing[]) {
    window.localStorage.setItem("encaja:listings:v1", JSON.stringify(values));
  }

  async function addSecond() {
    paste("El mismo depa");
    await screen.findByRole("region", { name: "Datos del aviso" });
  }

  beforeEach(() => {
    read.mockReset();
    read.mockResolvedValue({ status: "read", listing: second });
    window.localStorage.clear();
  });

  it("asks before saving the second one", async () => {
    store(first);
    open();
    await addSecond();

    expect(screen.getByRole("status").textContent).toBe(question);
    expect(
      screen.getByText("Miraflores · S/ 2,500 · 70 m² · 2 dorm."),
    ).toBeDefined();
    expect(screen.queryByRole("button", { name: "Guardar" })).toBeNull();
    expect(stored()).toEqual([first]);
  });

  it("merges into the saved one, keeping its place and visit answer", async () => {
    const other = { ...first, facts: { ...first.facts, district: "Lince" } };
    store(first, other);
    window.localStorage.setItem("encaja:visits:v1", visits);
    open();
    await addSecond();
    click("Unir en uno solo");

    expect(screen.getByRole("status").textContent).toBe(
      "Unidos en un solo aviso.",
    );
    expect(stored()).toEqual([
      { ...first, facts: { ...first.facts, maintenance: "included" } },
      other,
    ]);
    expect(window.localStorage.getItem("encaja:visits:v1")).toBe(visits);
    expect(box()).toHaveProperty("value", "");
  });

  it("merges into one saved before features were read", async () => {
    const { rent, maintenance, areaM2, bedrooms, district } = first.facts;
    const older = {
      ...first,
      facts: { rent, maintenance, areaM2, bedrooms, district },
    };
    read.mockResolvedValue({
      status: "read",
      listing: { ...second, facts: { ...second.facts, petsAllowed: false } },
    });
    window.localStorage.setItem("encaja:listings:v1", JSON.stringify([older]));
    open();
    await addSecond();
    click("Unir en uno solo");

    expect(stored()).toEqual([
      {
        ...first,
        facts: {
          ...first.facts,
          maintenance: "included",
          petsAllowed: false,
        },
      },
    ]);
  });

  it("keeps both when asked", async () => {
    store(first);
    open();
    await addSecond();
    click("Guardar los dos");

    expect(stored()).toEqual([first, second]);
  });

  it("does not ask when a fact is missing", async () => {
    store(listing);
    read.mockResolvedValue({ status: "read", listing });
    open();
    await addSecond();

    expect(screen.queryByText(question)).toBeNull();
    click("Guardar");
    expect(stored()).toEqual([listing, listing]);
  });

  it("asks for a listing typed by hand too", () => {
    store(first);
    open();
    click(/Llénalo a mano/);
    fill("Moneda del alquiler", "PEN");
    fill("Alquiler al mes", "2,500");
    fill("Distrito", "Miraflores");
    fill("Área (m²)", "70");
    fill("Dormitorios", "2");
    click("Guardar");

    expect(screen.getByRole("status").textContent).toBe(question);
    expect(stored()).toEqual([first]);
    click("Cancelar");
    expect(box()).toBeDefined();
  });

  it("does not merge into a listing that another tab changed", async () => {
    store(first);
    open();
    await addSecond();
    const changed = { ...first, facts: { ...first.facts, bedrooms: 3 } };
    store(changed);
    click("Unir en uno solo");

    expect(screen.getByRole("alert").textContent).toContain(
      "El aviso guardado cambió",
    );
    expect(stored()).toEqual([changed]);
    expect(screen.getByRole("button", { name: "Guardar" })).toBeDefined();
  });

  it("merges in the account without saving a second one", async () => {
    const save = vi.fn(async () => {});
    const merge = vi.fn(async () => true);
    open({ listings: [{ ...first, id: "a1" }], save, merge });
    await addSecond();
    click("Unir en uno solo");

    expect(await screen.findByText("Unidos en un solo aviso.")).toBeDefined();
    expect(merge).toHaveBeenCalledExactlyOnceWith({
      id: "a1",
      before: first,
      added: second,
    });
    expect(save).not.toHaveBeenCalled();
  });

  it.each([
    ["Unir en uno solo", "Guardar los dos"],
    ["Guardar los dos", "Unir en uno solo"],
  ])("shows busy only on %s while it runs", async (pressed, other) => {
    const pending = () => new Promise<never>(() => {});
    open({
      listings: [{ ...first, id: "a1" }],
      save: pending,
      merge: pending,
    });
    await addSecond();
    click(pressed);

    const busy = (name: string) =>
      screen.getByRole("button", { name }).getAttribute("aria-busy");
    expect(busy(pressed)).toBe("true");
    expect(busy(other)).toBeNull();
  });

  it("keeps the question when the account listing changed", async () => {
    const save = vi.fn(async () => {});
    const merge = async () => false;
    open({ listings: [{ ...first, id: "a1" }], save, merge });
    await addSecond();
    click("Unir en uno solo");

    expect(await screen.findByText(/El aviso guardado cambió/)).toBeDefined();
    expect(screen.getByText(question)).toBeDefined();
  });
});

const sale: SaleListing = {
  facts: {
    ...nothingStatedForSale,
    salePrice: { amount: 142000, currency: "USD" },
    district: "Lince",
    builtAreaM2: 78,
    propertyType: "apartment",
  },
  providedByRenter: [],
  source: { kind: "pasted", permission: "none", url: null },
};

const rental: Listing = {
  ...listing,
  facts: {
    ...listing.facts,
    rent: { amount: 2300, currency: "PEN" },
    district: "Lince",
  },
};

function storedSales(): SaleListing[] {
  return JSON.parse(
    window.localStorage.getItem("encaja:sale-listings:v1") ?? "[]",
  );
}

describe("AddListing with a home for sale", () => {
  beforeEach(() => {
    read.mockReset();
    window.localStorage.clear();
  });

  it("shows only the district below a sale titled by its street", async () => {
    read.mockResolvedValue({
      status: "read_sale",
      listing: {
        ...sale,
        facts: { ...sale.facts, address: "Av. Inventada 123" },
      },
    });
    open();
    paste("Vendo depa en Lince");
    await screen.findByText("Revisa y guarda.");

    const heading = screen.getByRole("heading");
    expect(heading.textContent).toBe("Depa en Av. Inventada 123");
    expect(heading.nextElementSibling?.textContent).toBe("Lince");
  });

  it("saves a pasted sale with its total price, never as a rent", async () => {
    read.mockResolvedValue({ status: "read_sale", listing: sale });
    open();
    paste("Vendo depa en Lince");
    await screen.findByText("Revisa y guarda.");

    expect(screen.getByRole("heading").textContent).toBe(
      "Depa de 78\u00a0m² construidos",
    );
    expect(screen.getByText("Lince")).toBeDefined();
    expect(screen.getByText("US$ 142,000")).toBeDefined();
    expect(screen.queryByText(/al mes$/, { selector: "p" })).toBeNull();
    click("Guardar");

    expect(storedSales()).toEqual([sale]);
    expect(stored()).toEqual([]);
    expect(savedTitles()).toEqual([
      "En venta · Depa de 78\u00a0m² construidos · Lince · US$ 142,000",
    ]);
  });

  it.each([
    ["both", "Este aviso ofrece venta y alquiler", "Venta"],
    ["unclear", "El texto no dice qué es este precio", "Alquiler"],
  ] as const)(
    "asks when the advert is %s and saves only the answer",
    async (reason, question, answer) => {
      read.mockResolvedValue({
        status: "choose",
        reason,
        rental,
        sale,
      });
      open();
      paste("Depa en Lince");

      expect((await screen.findByRole("status")).textContent).toContain(
        question,
      );
      expect(window.localStorage.length).toBe(0);
      click(new RegExp(`^${answer}`));
      click("Guardar");

      expect(storedSales()).toHaveLength(answer === "Venta" ? 1 : 0);
      expect(stored()).toHaveLength(answer === "Alquiler" ? 1 : 0);
    },
  );

  it("keeps the same home for rent and for sale without asking to merge", async () => {
    window.localStorage.setItem("encaja:listings:v1", JSON.stringify([rental]));
    read.mockResolvedValue({ status: "read_sale", listing: sale });
    open();
    paste("Vendo depa en Lince");
    await screen.findByText("Revisa y guarda.");
    click("Guardar");

    expect(screen.getByText("Guardado.")).toBeDefined();
    expect(screen.queryByRole("button", { name: /Unir/ })).toBeNull();
    expect(stored()).toHaveLength(1);
    expect(storedSales()).toHaveLength(1);
  });

  it("types a sale by hand, asking its total price", () => {
    open();
    click(/Llénalo a mano/);
    fireEvent.click(screen.getByRole("radio", { name: "Venta" }));
    expect(screen.queryByLabelText("Alquiler al mes")).toBeNull();
    click("Guardar");
    expect(screen.getByText("Falta el precio y su moneda.")).toBeDefined();

    fill("Moneda del precio", "USD");
    fill("Precio total", "142,000");
    fill("Distrito", "Lince");
    click("Guardar");

    expect(storedSales()[0]!.facts.salePrice).toEqual({
      amount: 142000,
      currency: "USD",
    });
    expect(stored()).toEqual([]);
  });

  it("starts on sale for a search to buy and takes its adverts", () => {
    window.localStorage.setItem(
      "encaja:needs:v1",
      JSON.stringify({
        operation: "buy",
        budget: { maxTotal: 150000, currency: "USD", priority: "must" },
        districts: { slugs: ["lince"], priority: "must" },
      }),
    );
    open();

    expect(box()).toBeDefined();
    click(/Llénalo a mano/);
    expect(screen.getByRole("radio", { name: "Venta" })).toHaveProperty(
      "checked",
      true,
    );
  });

  it("corrects a saved sale", () => {
    window.localStorage.setItem(
      "encaja:sale-listings:v1",
      JSON.stringify([sale]),
    );
    open();
    click("Corregir datos");
    fill("Precio total", "139000");
    click("Guardar");

    expect(storedSales()[0]).toMatchObject({
      facts: { salePrice: { amount: 139000 } },
      providedByRenter: ["salePrice"],
    });
  });

  it("saves and moves sales in the account", async () => {
    window.localStorage.setItem(
      "encaja:sale-listings:v1",
      JSON.stringify([sale]),
    );
    const save = vi.fn(async () => {});
    const sales = { listings: [], save, correct: async () => true };
    open({ listings: [], save: vi.fn(), sales });
    click(/Pasar a tu cuenta/);

    expect(await screen.findByText("Guardado.")).toBeDefined();
    expect(save).toHaveBeenCalledExactlyOnceWith([sale]);
    expect(storedSales()).toEqual([]);
  });
});
