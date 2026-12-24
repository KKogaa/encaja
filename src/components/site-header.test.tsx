import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SiteHeader } from "./site-header";

describe("SiteHeader", () => {
  it("links home by name, with a mark that assistive technology skips", () => {
    render(<SiteHeader>{null}</SiteHeader>);
    const home = screen.getByRole("link", { name: "encaja" });
    expect(home.getAttribute("href")).toBe("/");
    expect(home.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });
});
