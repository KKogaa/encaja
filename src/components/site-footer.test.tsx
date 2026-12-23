import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SiteFooter } from "./site-footer";

function sourceLink() {
  render(<SiteFooter />);
  return screen
    .getByRole("link", { name: "Código fuente" })
    .getAttribute("href");
}

describe("SiteFooter", () => {
  beforeEach(() => {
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

  it("reaches the terms and the complaints book once there is a seller", () => {
    const { rerender } = render(<SiteFooter />);
    expect(screen.queryByRole("link", { name: "Términos" })).toBeNull();

    vi.stubEnv("SELLER_NAME", "Vendedor de prueba");
    vi.stubEnv("SELLER_RUC", "00000000000");
    vi.stubEnv("SELLER_ADDRESS", "Dirección de prueba");
    vi.stubEnv("SELLER_EMAIL", "ventas@example.com");
    rerender(<SiteFooter />);

    const links = ["Términos", "Libro de reclamaciones"].map((name) =>
      screen.getByRole("link", { name }).getAttribute("href"),
    );
    expect(links).toEqual(["/terminos", "/reclamos"]);
  });
});
