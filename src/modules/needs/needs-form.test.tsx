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

function summaryRows() {
  const summary = screen.getByRole("region", {
    name: "Tus necesidades guardadas",
  });
  return within(summary)
    .getAllByRole("listitem")
    .map((item) => item.textContent);
}

describe("NeedsForm", () => {
  beforeEach(() => {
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
    type("Dormitorios (mínimo)", "2");
    type("Balcón", "nice");
    save();

    expect(summaryRows()).toEqual([
      "Presupuesto: hasta S/ 2,500 al mesImprescindible",
      "Distrito: MirafloresImprescindible",
      "Dormitorios: 2 o másImprescindible",
      "BalcónDeseable",
    ]);
  });

  it("keeps saved needs after a reload", async () => {
    const first = await openForm();
    type("Presupuesto máximo", "900");
    type("Moneda", "USD");
    type("Prioridad de presupuesto", "nice");
    fireEvent.click(screen.getByLabelText("Miraflores"));
    save();
    first.unmount();

    await openForm();

    expect(screen.getByLabelText("Presupuesto máximo")).toHaveProperty(
      "value",
      "900",
    );
    expect(screen.getByLabelText("Miraflores")).toHaveProperty("checked", true);
    expect(summaryRows()[0]).toBe("Presupuesto: hasta US$ 900 al mesDeseable");
  });

  it("says what is missing and keeps the entries", async () => {
    await openForm();
    type("Dormitorios (mínimo)", "2");
    save();

    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("Falta tu presupuesto máximo.");
    expect(alert.textContent).toContain("Falta el distrito");
    expect(screen.getByLabelText("Dormitorios (mínimo)")).toHaveProperty(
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

    expect(screen.getByRole("alert").textContent).toContain("sin comas");
    expect(window.localStorage.length).toBe(0);
  });

  it("says when saved needs cannot be read", async () => {
    window.localStorage.setItem("encaja:needs:v1", "not json");
    await openForm();

    expect(screen.getByRole("alert").textContent).toContain("No pudimos leer");
  });
});
