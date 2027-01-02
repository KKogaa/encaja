import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SiteHeader } from "./site-header";

const at = vi.hoisted(() => ({ path: "/opciones" }));
vi.mock("next/navigation", () => ({ usePathname: () => at.path }));

const signOut = vi.fn();

function app(offers = { connect: true, alerts: true }) {
  return (
    <>
      <SiteHeader
        state="in"
        {...offers}
        signOut={{
          bar: null,
          menu: (
            <button type="button" onClick={signOut}>
              Salir
            </button>
          ),
        }}
      />
      <main>Tus opciones</main>
      <footer inert>Ya apagado</footer>
    </>
  );
}

function openMenu() {
  const button = screen.getByRole("button", { name: "Abrir menú" });
  fireEvent.click(button);
  return button;
}

function menu() {
  return screen.queryByRole("navigation", { name: "Menú" });
}

function rowNames() {
  return Array.from(menu()!.querySelectorAll("ul"), (group) =>
    Array.from(group.querySelectorAll("li"), (row) => row.textContent),
  );
}

beforeEach(() => {
  at.path = "/opciones";
  signOut.mockClear();
});

describe("PhoneMenu", () => {
  it("groups the places, the tools and the way out", () => {
    render(app());
    expect(menu()).toBeNull();
    openMenu();
    expect(rowNames()).toEqual([
      ["Buscar", "Opciones", "Guardados", "Necesidades", "Alertas"],
      ["Tus avisos", "Comparar", "Conectar IA"],
      ["Salir"],
    ]);
  });

  it("leaves out what is off", () => {
    render(app({ connect: false, alerts: false }));
    openMenu();
    expect(rowNames()).toEqual([
      ["Buscar", "Opciones", "Guardados", "Necesidades"],
      ["Tus avisos", "Comparar"],
      ["Salir"],
    ]);
  });

  it("says whether it is open and which page is the current one", () => {
    render(app());
    const button = openMenu();
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(button.getAttribute("aria-controls")).toBe(menu()!.id);
    expect(button.getAttribute("aria-label")).toBe("Cerrar menú");
    expect(
      within(menu()!)
        .getByRole("link", { name: "Opciones" })
        .getAttribute("aria-current"),
    ).toBe("page");
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(menu()).toBeNull();
  });

  it.each([
    ["Esc", () => fireEvent.keyDown(document, { key: "Escape" })],
    [
      "a tap outside",
      () => fireEvent.click(document.querySelector("[data-scrim]")!),
    ],
    [
      "a tap on the bar",
      () => fireEvent.click(screen.getByRole("link", { name: "Mi cuenta" })),
    ],
    ["its button", () => fireEvent.click(screen.getByLabelText("Cerrar menú"))],
    [
      "the row of the current page",
      () => fireEvent.click(within(menu()!).getByText("Opciones")),
    ],
  ])("closes with %s and gives focus back", (_, close) => {
    render(app());
    const button = openMenu();
    expect(document.activeElement?.textContent).toBe("Buscar");
    close();
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("stays open on a tap between rows", () => {
    render(app());
    openMenu();
    fireEvent.click(menu()!);
    expect(menu()).toBeTruthy();
  });

  it("signs out from its last row", () => {
    render(app());
    openMenu();
    fireEvent.click(within(menu()!).getByRole("button", { name: "Salir" }));
    expect(signOut).toHaveBeenCalledOnce();
    expect(menu()).toBeNull();
  });

  it("keeps the page behind out of reach only while open", () => {
    render(app());
    const page = screen.getByText("Tus opciones");
    const alreadyInert = screen.getByText("Ya apagado");
    const button = openMenu();
    expect(page.hasAttribute("inert")).toBe(true);
    fireEvent.click(button);
    expect(page.hasAttribute("inert")).toBe(false);
    expect(alreadyInert.hasAttribute("inert")).toBe(true);
  });

  it("closes when the page changes, and stays closed on the way back", () => {
    const { rerender } = render(app());
    openMenu();
    at.path = "/alertas";
    rerender(app());
    expect(menu()).toBeNull();
    at.path = "/opciones";
    rerender(app());
    expect(menu()).toBeNull();
  });

  it("closes when the full bar takes over", () => {
    const wide = new EventTarget();
    vi.stubGlobal("matchMedia", () => wide);
    render(app());
    openMenu();
    act(() => {
      wide.dispatchEvent(new Event("change"));
    });
    expect(menu()).toBeNull();
  });
});
