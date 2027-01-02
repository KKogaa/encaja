import { render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SiteHeader } from "./site-header";

const at = vi.hoisted(() => ({ path: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => at.path }));

const connectName = "Conectar IA: Agregar a Claude o ChatGPT";

function show(props: Partial<ComponentProps<typeof SiteHeader>> = {}) {
  render(
    <SiteHeader
      state="in"
      connect
      alerts
      signIn={<button type="button">Ingresar</button>}
      signOut={{
        bar: <button type="button">Salir</button>,
        menu: <button type="button">Salir</button>,
      }}
      {...props}
    />,
  );
}

function current() {
  return screen
    .getAllByRole("link")
    .filter((link) => link.getAttribute("aria-current") === "page")
    .map((link) => link.textContent);
}

beforeEach(() => {
  at.path = "/";
});

describe("SiteHeader", () => {
  it("links home by name, with a mark that assistive technology skips", () => {
    show();
    const home = screen.getByRole("link", { name: "encaja" });
    expect(home.getAttribute("href")).toBe("/");
    expect(home.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("names the places of the app once signed in", () => {
    show();
    const places = within(screen.getByRole("navigation")).getAllByRole("link");
    expect(
      places.map((place) => [place.textContent, place.getAttribute("href")]),
    ).toEqual([
      ["Buscar", "/"],
      ["Opciones", "/opciones"],
      ["Guardados", "/guardados"],
      ["Necesidades", "/necesidades"],
      ["Alertas", "/alertas"],
    ]);
    screen.getByRole("link", { name: "Mi cuenta" });
    expect(screen.queryByRole("link", { name: connectName })).toBeNull();
    screen.getByRole("button", { name: "Salir" });
    expect(screen.queryByRole("button", { name: "Ingresar" })).toBeNull();
  });

  it("offers signing in, and no places, while signed out", () => {
    show({ state: "out" });
    screen.getByRole("button", { name: "Ingresar" });
    expect(
      screen.getByRole("link", { name: "Guardados" }).getAttribute("href"),
    ).toBe("/guardados");
    expect(screen.queryByRole("link", { name: connectName })).toBeNull();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.queryByRole("link", { name: "Mi cuenta" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Salir" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Abrir menú" })).toBeNull();
  });

  it("offers no account button while accounts are off", () => {
    show({ state: "off", connect: false });
    expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual(
      ["encaja", "Guardados"],
    );
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("leaves out alerts and the assistant while they are off", () => {
    show({ connect: false, alerts: false });
    expect(screen.queryByRole("link", { name: "Alertas" })).toBeNull();
    expect(screen.queryByRole("link", { name: connectName })).toBeNull();
  });

  it.each([
    ["/opciones", ["Opciones"]],
    ["/guardados", ["Guardados"]],
    ["/cuenta", ["Mi cuenta"]],
    ["/terminos", []],
  ])("marks the current page on %s", (path, marked) => {
    at.path = path;
    show();
    expect(current()).toEqual(marked);
  });
});
