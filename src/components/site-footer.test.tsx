import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SiteFooter } from "./site-footer";

const at = vi.hoisted(() => ({ path: "/", hasAssistant: false }));
vi.mock("next/navigation", () => ({ usePathname: () => at.path }));
vi.mock("@/modules/assistant/config", () => ({
  assistantConfig: () => ({ enabled: at.hasAssistant }),
}));

function sourceLink() {
  render(<SiteFooter />);
  return screen
    .getByRole("link", { name: "Código fuente" })
    .getAttribute("href");
}

describe("SiteFooter", () => {
  beforeEach(() => {
    at.path = "/";
    at.hasAssistant = false;
    vi.stubEnv("VERCEL_GIT_REPO_OWNER", undefined);
    vi.stubEnv("VERCEL_GIT_REPO_SLUG", undefined);
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", undefined);
  });

  afterEach(() => vi.unstubAllEnvs());

  it("links to the repository outside a deployment", () => {
    expect(sourceLink()).toBe("https://github.com/KKogaa/encaja");
  });

  it("links to the deployed commit, also in a fork", () => {
    vi.stubEnv("VERCEL_GIT_REPO_OWNER", "someone");
    vi.stubEnv("VERCEL_GIT_REPO_SLUG", "fork");
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "abc123");
    expect(sourceLink()).toBe("https://github.com/someone/fork/tree/abc123");
  });

  it.each([
    ["/", false],
    ["/cuenta", true],
  ])("on %s, lays the floor above the links: %s", (path, isLaid) => {
    at.path = path;
    expect(sourceLink()).toBe("https://github.com/KKogaa/encaja");
    expect(document.querySelector("[data-loose-tile]") !== null).toBe(isLaid);
  });

  it("links to the assistant page once access is on", () => {
    at.hasAssistant = true;
    render(<SiteFooter />);
    expect(
      screen.getByRole("link", { name: "Conectar IA" }).getAttribute("href"),
    ).toBe("/conectar");
  });

  it("links to prices even without a seller", () => {
    render(<SiteFooter />);
    expect(
      screen.getByRole("link", { name: "Cuánto cuesta" }).getAttribute("href"),
    ).toBe("/creditos");
    expect(screen.queryByRole("link", { name: "Términos" })).toBeNull();
  });

  it("reaches prices, terms and the complaints book once there is a seller", () => {
    const { rerender } = render(<SiteFooter />);
    expect(screen.queryByRole("link", { name: "Términos" })).toBeNull();

    vi.stubEnv("SELLER_NAME", "Vendedor de prueba");
    vi.stubEnv("SELLER_RUC", "00000000000");
    vi.stubEnv("SELLER_ADDRESS", "Dirección de prueba");
    vi.stubEnv("SELLER_EMAIL", "ventas@example.com");
    rerender(<SiteFooter />);

    const nav = screen.getByRole("navigation");
    const links = Array.from(nav.querySelectorAll("a")).map((a) => [
      a.textContent,
      a.getAttribute("href"),
    ]);
    expect(links).toEqual([
      ["Cuánto cuesta", "/creditos"],
      ["Términos", "/terminos"],
      ["Libro de reclamaciones", "/reclamos"],
    ]);
  });
});
