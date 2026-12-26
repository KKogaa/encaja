import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Needs } from "./schema";
import { StartNeeds } from "./start-needs";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const needs: Needs = {
  budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};

const page = (
  <StartNeeds
    districts={[{ slug: "lince", name: "Lince" }]}
    explain={async () => []}
    maxTextLength={600}
  />
);

const link = (name: string) =>
  screen.getByRole("link", { name }).getAttribute("href");

describe("the first page for a visitor", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    router.replace.mockReset();
  });

  it("offers the options and the message field for saved needs", () => {
    window.localStorage.setItem("encaja:needs:v1", JSON.stringify(needs));

    render(page);

    expect(
      screen.getByRole("button", { name: "Ver mis opciones" }),
    ).toBeDefined();
    expect(link("Cambiar lo que necesito")).toBe("/necesidades");
    expect(link("Cuánto cuesta")).toBe("/creditos");
    expect(screen.getByRole("textbox")).toBeDefined();
  });

  it("never sends the message field from the server", () => {
    const html = renderToString(page);

    expect(html).toContain("Cargando…");
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain("<input");
  });

  it("goes to the form for needs that cannot be read, keeping them", () => {
    window.localStorage.setItem("encaja:needs:v1", "{");

    render(page);

    expect(router.replace).toHaveBeenCalledWith("/necesidades");
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(window.localStorage.getItem("encaja:needs:v1")).toBe("{");
  });
});
