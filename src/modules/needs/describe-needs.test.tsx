import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Read } from "./describe-needs";
import { NeedsForm } from "./needs-form";

const text = "2 cuartos en Lince, máximo 2500, ojalá con balcón";

function open(read: Read) {
  render(<NeedsForm reader={{ read, maxTextLength: 600 }} />);
  type("Cuéntalo con tus palabras", text);
  click("Continuar");
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function listed(priority: string) {
  return within(screen.getByRole("list", { name: priority }))
    .getAllByRole("listitem")
    .map((item) => item.textContent);
}

const read = vi.fn<Read>();

describe("describing needs in one's own words", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    read.mockReset();
    window.localStorage.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ districts: [{ slug: "lince", name: "Lince" }] }),
      ),
    );
  });

  it("fills the form, which can be edited before saving", async () => {
    read.mockResolvedValue({
      status: "read",
      draft: {
        budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
        districts: { slugs: ["lince"], priority: "must" },
        bedrooms: { min: 2, priority: "must" },
        balcony: { priority: "nice" },
      },
      uncovered: ["Barranco"],
      ignored: [],
    });
    open(read);
    await screen.findByLabelText("Lince");

    expect(screen.getByText("Aún no cubrimos: Barranco.")).toBeDefined();
    type("Presupuesto máximo", "2600");
    click("Guardar");

    expect(listed("Obligatorio")).toEqual([
      "Hasta S/ 2,600 al mes",
      "Lince",
      "Dormitorios: 2 o más",
    ]);
    expect(listed("Deseable")).toEqual(["Balcón"]);
  });

  it("asks the clarifying question and sends the answer", async () => {
    read
      .mockResolvedValueOnce({ status: "question", question: "¿Qué precio?" })
      .mockResolvedValueOnce({ status: "failed" });
    open(read);

    await screen.findByLabelText("¿Qué precio?");
    expect(screen.getByRole("alert").textContent).toBe("¿Qué precio?");
    type("¿Qué precio?", "2500");
    click("Continuar");
    await screen.findByRole("alert");

    expect(read).toHaveBeenLastCalledWith({
      text,
      followUp: { question: "¿Qué precio?", answer: "2500" },
    });
  });

  it("ignores a reading that arrives after the renter left", async () => {
    let arrive: (reading: Awaited<ReturnType<Read>>) => void = () => {};
    read.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    open(read);

    click("Llenar el formulario");
    await screen.findByLabelText("Lince");
    await act(async () =>
      arrive({
        status: "read",
        draft: {
          budget: { maxMonthly: 900, currency: "USD", priority: "must" },
        },
        uncovered: [],
        ignored: [],
      }),
    );

    expect(screen.queryByText("Revisa y guarda.")).toBeNull();
    expect(screen.getByLabelText("Presupuesto máximo")).toHaveProperty(
      "value",
      "",
    );
  });

  it.each([
    ["cannot read it", async () => ({ status: "failed" as const })],
    ["cannot be reached", () => Promise.reject(new Error("offline"))],
  ])("keeps the text and offers the form when it %s", async (_, answer) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    read.mockImplementation(answer);
    open(read);

    await screen.findByRole("alert");
    expect(screen.getByRole("textbox")).toHaveProperty("value", text);
    click("Llenar el formulario");

    expect(await screen.findByLabelText("Lince")).toBeDefined();
    expect(screen.getByText(text)).toBeDefined();
  });
});
