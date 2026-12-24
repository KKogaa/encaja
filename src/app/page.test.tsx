import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import HomePage from "./page";

describe("HomePage", () => {
  it("shows the headline and the one way to start", () => {
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(new Promise(() => {})));
    render(<HomePage />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Encuentra el depa que encaja contigo.",
    );
    expect(
      screen.getAllByRole("link").map((link) => link.getAttribute("href")),
    ).toEqual(["/necesidades"]);
  });
});
