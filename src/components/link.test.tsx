import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TextLink } from "./link";

describe("text link", () => {
  it("leads to its page", () => {
    render(<TextLink href="/creditos">Comprar créditos</TextLink>);
    const link = screen.getByRole("link", { name: "Comprar créditos" });
    expect(link.getAttribute("href")).toBe("/creditos");
  });
});
