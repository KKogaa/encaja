import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NeedsForm } from "./needs-form";

async function openForm() {
  const view = render(<NeedsForm />);
  await districtField();
  return view;
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function save() {
  fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
}

function choose(label: string) {
  const [group, option] = label.split(": ");
  fireEvent.click(
    option
      ? within(screen.getByRole("group", { name: group })).getByLabelText(
          option,
        )
      : screen.getByLabelText(label),
  );
}

const districtField = () =>
  screen.findByRole("combobox", { name: "Agregar distrito" });

function pick(name: string) {
  const field = screen.getByRole("combobox", { name: "Agregar distrito" });
  fireEvent.change(field, { target: { value: name } });
  fireEvent.click(screen.getByRole("option", { name }));
}

function listed(priority: string) {
  return within(screen.getByRole("list", { name: priority }))
    .getAllByRole("listitem")
    .map((item) => item.textContent);
}

const describedBy = (field: Element) =>
  document.getElementById(field.getAttribute("aria-describedby") ?? "")
    ?.textContent;

describe("NeedsForm", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          districts: [{ slug: "miraflores", name: "Miraflores" }],
        }),
      ),
    );
  });

  it("shows each saved need as must-have or nice-to-have", async () => {
    await openForm();
    type("Presupuesto máximo", "2500");
    pick("Miraflores");
    type("Dormitorios, mínimo", "2");
    choose("Balcón: Deseable");
    save();

    expect(listed("Obligatorio")).toEqual([
      "Hasta S/ 2,500 al mes",
      "Miraflores",
      "Dormitorios: 2 o más",
    ]);
    expect(listed("Deseable")).toEqual(["Balcón"]);
  });

  it("lists the equipment of one priority together", async () => {
    await openForm();
    type("Presupuesto máximo", "2500");
    pick("Miraflores");
    choose("Amoblado: Obligatorio");
    choose("Refrigeradora: Deseable");
    choose("Lavadora: Deseable");
    save();

    expect(listed("Obligatorio").at(-1)).toBe("Equipamiento: amoblado");
    expect(listed("Deseable")).toEqual([
      "Equipamiento: refrigeradora, lavadora",
    ]);
  });

  it("keeps saved needs after a reload", async () => {
    const first = await openForm();
    type("Presupuesto máximo", "900");
    type("Moneda", "USD");
    choose("Presupuesto: Deseable");
    pick("Miraflores");
    save();
    first.unmount();

    render(<NeedsForm />);
    expect(await screen.findByText("Miraflores")).toBeDefined();
    expect(listed("Deseable")).toEqual(["Hasta US$ 900 al mes"]);
    fireEvent.click(screen.getByRole("button", { name: "Cambiar" }));

    expect(screen.getByLabelText("Presupuesto máximo")).toHaveProperty(
      "value",
      "900",
    );
    expect(
      screen.getByRole("button", { name: "Quitar Miraflores" }),
    ).toBeDefined();
  });

  it("says what is missing and keeps the entries", async () => {
    await openForm();
    type("Dormitorios, mínimo", "2");
    save();

    const budget = screen.getByLabelText("Presupuesto máximo");
    expect(budget.getAttribute("aria-invalid")).toBe("true");
    expect(describedBy(budget)).toBe("Falta el presupuesto.");
    expect(
      describedBy(screen.getByRole("combobox", { name: "Agregar distrito" })),
    ).toContain("Falta el distrito");
    expect(document.activeElement).toBe(budget);
    expect(screen.getByLabelText("Dormitorios, mínimo")).toHaveProperty(
      "value",
      "2",
    );
    expect(window.localStorage.length).toBe(0);
  });

  it("rejects an ambiguous number instead of guessing it", async () => {
    await openForm();
    type("Presupuesto máximo", "2,500");
    pick("Miraflores");
    save();

    expect(screen.getByRole("alert").textContent).toContain("solo números");
    expect(window.localStorage.length).toBe(0);
  });

  it.each([[[]], [["miraflores"]]])(
    "keeps the place it can't show yet, with districts %j",
    async (slugs) => {
      const near = {
        place: "parque-inventado",
        name: "el Parque Inventado",
        maxMeters: 1_000,
        priority: "must",
      };
      const saved = {
        budget: { maxMonthly: 1800, currency: "PEN", priority: "must" },
        ...(slugs.length > 0 && { districts: { slugs, priority: "must" } }),
        near,
      };
      window.localStorage.setItem("encaja:needs:v1", JSON.stringify(saved));
      render(<NeedsForm />);
      await screen.findByText("A 1 km o menos del Parque Inventado");
      fireEvent.click(screen.getByRole("button", { name: "Cambiar" }));
      await districtField();
      type("Presupuesto máximo", "2000");
      save();

      expect(listed("Obligatorio")).toContain(
        "A 1 km o menos del Parque Inventado",
      );
      expect(
        JSON.parse(window.localStorage.getItem("encaja:needs:v1") ?? ""),
      ).toEqual({ ...saved, budget: { ...saved.budget, maxMonthly: 2000 } });
    },
  );

  it("says when saved needs cannot be read", async () => {
    window.localStorage.setItem("encaja:needs:v1", "not json");
    await openForm();

    expect(screen.getByRole("alert").textContent).toContain("No pudimos leer");
  });

  it("says when the browser does not let it save", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    await openForm();
    type("Presupuesto máximo", "2500");
    pick("Miraflores");
    save();

    expect(screen.getByRole("alert").textContent).toContain("no permite");
    expect(screen.getByLabelText("Presupuesto máximo")).toHaveProperty(
      "value",
      "2500",
    );
  });

  describe("signed in", () => {
    const needs = {
      budget: { maxMonthly: 1800, currency: "PEN", priority: "must" },
      districts: { slugs: ["miraflores"], priority: "must" },
    } as const;
    const stored = { ...needs, districts: { ...needs.districts } };
    const credits = {
      balance: 2,
      freeRefinements: 0,
      refinementsPerCredit: 3,
      paid: [],
    };
    const inBrowser = () =>
      window.localStorage.setItem("encaja:needs:v1", JSON.stringify(needs));

    it("shows the account's search, not the browser's", async () => {
      inBrowser();
      const account = {
        credits,
        mark: "account-mark",
        stored: {
          status: "saved" as const,
          needs: {
            ...stored,
            budget: { ...needs.budget, maxMonthly: 3000 },
            districts: { slugs: ["miraflores"], priority: "must" as const },
          },
        },
        save: vi.fn(),
      };
      render(<NeedsForm account={account} />);

      expect(await screen.findByText("Hasta S/ 3,000 al mes")).toBeDefined();
      expect(screen.getByText(/en tu cuenta/)).toBeDefined();
    });

    it("moves what was typed before signing in into the account", async () => {
      inBrowser();
      const account = {
        credits,
        mark: "account-mark",
        stored: { status: "empty" as const },
        save: vi.fn(),
      };
      render(<NeedsForm account={account} />);
      await districtField();
      save();

      expect(await screen.findByText(/en tu cuenta/)).toBeDefined();
      expect(account.save).toHaveBeenCalledExactlyOnceWith(needs);
      expect(window.localStorage.length).toBe(0);
    });

    it.each([
      [
        { freeRefinements: 2 },
        "Ver la lista nueva usará 1 de tus 2 ajustes gratis.",
      ],
      [
        { freeRefinements: 1 },
        "Ver la lista nueva usará tu último ajuste gratis.",
      ],
      [
        {},
        "La lista nueva cuesta 1 crédito e incluye 3 ajustes. Te quedan 2 créditos.",
      ],
      [
        { balance: 0 },
        "No tienes créditos para ver otra lista. Cuesta 1 crédito e incluye 3 ajustes.",
      ],
      [
        { refinementsPerCredit: 0 },
        "La lista nueva cuesta 1 crédito. Te quedan 2 créditos.",
      ],
    ])(
      "says before saving what the new list will use: %o",
      async (has, use) => {
        const account = {
          credits: { ...credits, ...has },
          mark: "account-mark",
          stored: { status: "empty" as const },
          save: vi.fn(),
        };
        render(<NeedsForm account={account} />);

        expect(
          await screen.findByText(`Guardar es gratis. ${use}`),
        ).toBeTruthy();
      },
    );

    it("shows no cost when signed out", async () => {
      await openForm();

      expect(screen.queryByText(/gratis|crédito/)).toBeNull();
    });

    it("says it is saving and blocks a second save", async () => {
      const account = {
        credits,
        mark: "account-mark",
        stored: { status: "empty" as const },
        save: vi.fn(() => new Promise<void>(() => {})),
      };
      render(<NeedsForm account={account} />);
      await districtField();
      type("Presupuesto máximo", "2500");
      pick("Miraflores");
      save();

      expect(screen.getByRole("button", { name: "Guardando…" })).toHaveProperty(
        "disabled",
        true,
      );
    });

    it("keeps the entries when the account cannot save", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const account = {
        credits,
        mark: "account-mark",
        stored: { status: "empty" as const },
        save: vi.fn().mockRejectedValue(new Error("down")),
      };
      render(<NeedsForm account={account} />);
      await districtField();
      type("Presupuesto máximo", "2500");
      pick("Miraflores");
      save();

      expect((await screen.findByRole("alert")).textContent).toContain(
        "No pudimos guardar",
      );
      expect(screen.getByLabelText("Presupuesto máximo")).toHaveProperty(
        "value",
        "2500",
      );
      expect(window.localStorage.length).toBe(0);
    });
  });

  it("opens the form filled when edit is requested, preferring a kept reading", async () => {
    const saved = {
      budget: { maxMonthly: 1800, currency: "PEN", priority: "must" },
      districts: { slugs: ["miraflores"], priority: "must" },
    };
    window.localStorage.setItem("encaja:needs:v1", JSON.stringify(saved));
    const view = render(<NeedsForm edit />);
    await districtField();

    expect(screen.getByLabelText("Presupuesto máximo")).toHaveProperty(
      "value",
      "1800",
    );
    expect(
      screen.queryByRole("link", { name: "Descríbelo con tus palabras" }),
    ).toBeNull();

    view.unmount();
    window.sessionStorage.setItem(
      "encaja:described:v1",
      JSON.stringify({
        text: "3 cuartos en Miraflores",
        reading: {
          status: "read",
          draft: { bedrooms: { min: 3, priority: "must" } },
          uncovered: [],
          ignored: [],
        },
      }),
    );
    render(<NeedsForm edit />);
    await districtField();

    expect(screen.getByLabelText("Dormitorios, mínimo")).toHaveProperty(
      "value",
      "3",
    );
    expect(screen.getByLabelText("Presupuesto máximo")).toHaveProperty(
      "value",
      "",
    );
  });

  it("fills the form from what was described, which can be edited before saving", async () => {
    window.sessionStorage.setItem(
      "encaja:described:v1",
      JSON.stringify({
        text: "2 cuartos en Miraflores, máximo 2500",
        reading: {
          status: "read",
          draft: {
            budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
            districts: { slugs: ["miraflores"], priority: "must" },
            bedrooms: { min: 2, priority: "must" },
          },
          uncovered: ["Barranco"],
          ignored: [],
        },
      }),
    );
    await openForm();

    expect(window.localStorage.length).toBe(0);
    expect(
      screen.getByText("2 cuartos en Miraflores, máximo 2500"),
    ).toBeDefined();
    expect(screen.getByText("Aún no cubrimos: Barranco.")).toBeDefined();
    type("Presupuesto máximo", "2600");
    save();

    expect(listed("Obligatorio")).toEqual([
      "Hasta S/ 2,600 al mes",
      "Miraflores",
      "Dormitorios: 2 o más",
    ]);
    expect(window.sessionStorage.length).toBe(0);
  });

  it("never replaces saved needs with a kept reading", async () => {
    window.localStorage.setItem(
      "encaja:needs:v1",
      JSON.stringify({
        budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
        districts: { slugs: ["miraflores"], priority: "must" },
      }),
    );
    window.sessionStorage.setItem(
      "encaja:described:v1",
      JSON.stringify({
        text: "3 cuartos",
        reading: {
          status: "read",
          draft: { bedrooms: { min: 3, priority: "must" } },
          uncovered: [],
          ignored: [],
        },
      }),
    );
    render(<NeedsForm />);
    await screen.findByText("Miraflores");

    expect(listed("Obligatorio")).toEqual([
      "Hasta S/ 2,500 al mes",
      "Miraflores",
    ]);
    expect(screen.queryByText("3 cuartos")).toBeNull();
  });

  it("links to the first page when nothing was described", async () => {
    await openForm();

    expect(
      screen
        .getByRole("link", { name: "Descríbelo con tus palabras" })
        .getAttribute("href"),
    ).toBe("/");
  });

  it("asks an account to fill the form again when the browser's needs cannot be read", async () => {
    window.localStorage.setItem("encaja:needs:v1", "{");
    render(
      <NeedsForm
        account={{
          mark: "account-mark",
          stored: { status: "empty" },
          credits: {
            balance: 0,
            freeRefinements: 0,
            refinementsPerCredit: 3,
            paid: [],
          },
          save: vi.fn(),
        }}
      />,
    );

    expect((await screen.findByRole("alert")).textContent).toBe(
      "No pudimos leer lo guardado. Llénalo de nuevo.",
    );
  });

  it("drops the unreadable warning once needs are saved", async () => {
    window.localStorage.setItem("encaja:needs:v1", "not json");
    await openForm();
    type("Presupuesto máximo", "2500");
    pick("Miraflores");
    save();
    fireEvent.click(screen.getByRole("button", { name: "Cambiar" }));

    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("hides bedrooms and area for room searches and hints them for either", async () => {
    await openForm();
    expect(screen.getByLabelText("Dormitorios, mínimo")).toBeDefined();
    expect(screen.getByLabelText("Área (m²), mínimo")).toBeDefined();

    fireEvent.click(screen.getByRole("radio", { name: "Habitación" }));
    expect(screen.queryByLabelText("Dormitorios, mínimo")).toBeNull();
    expect(screen.queryByLabelText("Área (m²), mínimo")).toBeNull();

    fireEvent.click(screen.getByRole("radio", { name: "Cualquiera" }));
    expect(screen.getByLabelText("Dormitorios, mínimo")).toBeDefined();
    expect(screen.getByText("Solo cuenta para depas enteros.")).toBeDefined();
    expect(screen.getByText("No se usa si buscas cualquiera.")).toBeDefined();

    fireEvent.click(screen.getByRole("radio", { name: "Habitación" }));
    type("Presupuesto máximo", "1200");
    pick("Miraflores");
    save();

    expect(screen.getByText("una habitación").tagName).toBe("STRONG");
    expect(
      JSON.parse(window.localStorage.getItem("encaja:needs:v1") ?? "{}"),
    ).toMatchObject({ homeKind: "room" });
  });

  it("saves the districts added by name or alias", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          districts: [
            { slug: "san-borja", name: "San Borja" },
            { slug: "santiago-de-surco", name: "Santiago de Surco" },
          ],
        }),
      ),
    );
    render(<NeedsForm />);
    const field = await districtField();
    type("Presupuesto máximo", "2500");
    fireEvent.change(field, { target: { value: "surco" } });
    fireEvent.keyDown(field, { key: "Enter" });
    pick("San Borja");
    save();

    expect(listed("Obligatorio")).toEqual([
      "Hasta S/ 2,500 al mes",
      "San Borja o Santiago de Surco",
    ]);
  });
});

describe("NeedsForm to buy", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          districts: [{ slug: "miraflores", name: "Miraflores" }],
        }),
      ),
    );
  });

  it("asks a total price, not the monthly budget, and no rental needs", async () => {
    await openForm();
    type("Presupuesto máximo", "2500");
    choose("Comprar");

    const total = screen
      .getAllByLabelText<HTMLElement>("Precio total máximo")
      .find((element) => element instanceof HTMLInputElement);
    expect(total).toHaveProperty("value", "");
    expect(screen.queryByRole("group", { name: "Amoblado" })).toBeNull();
    expect(screen.queryByText("Habitación")).toBeNull();
    expect(screen.getByRole("group", { name: "Mascotas" })).toBeTruthy();
  });
});
