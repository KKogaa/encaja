import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TextButton, TextLink } from "./link";

describe("text link", () => {
  it("leads to its page", () => {
    render(<TextLink href="/creditos">Comprar créditos</TextLink>);
    const link = screen.getByRole("link", { name: "Comprar créditos" });
    expect(link.getAttribute("href")).toBe("/creditos");
  });

  it("can be an action that looks like a link", () => {
    const onClick = vi.fn();
    render(
      <TextButton type="button" onClick={onClick}>
        Deshacer
      </TextButton>,
    );
    screen.getByRole("button", { name: "Deshacer" }).click();
    expect(onClick).toHaveBeenCalledOnce();
  });
});
