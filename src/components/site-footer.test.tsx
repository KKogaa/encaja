import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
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

  it("links to the repository outside a deployment", () => {
    expect(sourceLink()).toBe("https://github.com/KKogaa/encaja");
  });

  it("links to the deployed commit, also in a fork", () => {
    vi.stubEnv("VERCEL_GIT_REPO_OWNER", "someone");
    vi.stubEnv("VERCEL_GIT_REPO_SLUG", "fork");
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "abc123");
    expect(sourceLink()).toBe("https://github.com/someone/fork/tree/abc123");
  });
});
