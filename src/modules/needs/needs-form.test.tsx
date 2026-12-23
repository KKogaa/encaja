import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NeedsForm } from "./needs-form";

async function openForm() {
  const view = render(<NeedsForm />);
  await screen.findByLabelText("Miraflores");
  return view;
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function save() {
  fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
}

function choose(label: string) {
  fireEvent.click(screen.getByLabelText(label));
}

function listed(priority: string) {
  return within(screen.getByRole("list", { name: priority }))
    .getAllByRole("listitem")
    .map((item) => item.textContent);
}

describe("NeedsForm", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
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
    fireEvent.click(screen.getByLabelText("Miraflores"));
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

  it("keeps saved needs after a reload", async () => {
    const first = await openForm();
    type("Presupuesto máximo", "900");
    type("Moneda", "USD");
    choose("Presupuesto: Deseable");
    fireEvent.click(screen.getByLabelText("Miraflores"));
    save();
    first.unmount();

    render(<NeedsForm />);
    expect(await screen.findByText("Miraflores")).toBeDefined();
    expect(listed("Deseable")).toEqual(["Hasta US$ 900 al mes"]);
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));

    expect(screen.getByLabelText("Presupuesto máximo")).toHaveProperty(
      "value",
      "900",
    );
    expect(screen.getByLabelText("Miraflores")).toHaveProperty("checked", true);
  });

  it("says what is missing and keeps the entries", async () => {
    await openForm();
    type("Dormitorios, mínimo", "2");
    save();

    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("Falta el presupuesto.");
    expect(alert.textContent).toContain("Falta el distrito");
    expect(screen.getByLabelText("Dormitorios, mínimo")).toHaveProperty(
      "value",
      "2",
    );
    expect(window.localStorage.length).toBe(0);
  });

  it("rejects an ambiguous number instead of guessing it", async () => {
    await openForm();
    type("Presupuesto máximo", "2,500");
    fireEvent.click(screen.getByLabelText("Miraflores"));
    save();

    expect(screen.getByRole("alert").textContent).toContain("solo números");
    expect(window.localStorage.length).toBe(0);
  });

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
    choose("Miraflores");
    save();

    expect(screen.getByRole("alert").textContent).toContain("no permite");
    expect(screen.getByLabelText("Presupuesto máximo")).toHaveProperty(
      "value",
      "2500",
    );
  });

  it("drops the unreadable warning once needs are saved", async () => {
    window.localStorage.setItem("encaja:needs:v1", "not json");
    await openForm();
    type("Presupuesto máximo", "2500");
    choose("Miraflores");
    save();
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));

    expect(screen.queryByRole("alert")).toBeNull();
  });
});
