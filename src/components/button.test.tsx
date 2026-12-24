import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Button, ButtonAnchor, ButtonLink } from "./button";

describe("button", () => {
  it("does nothing while disabled", () => {
    const onClick = vi.fn();
    render(
      <Button type="button" disabled onClick={onClick}>
        Guardando…
      </Button>,
    );
    screen.getByRole("button", { name: "Guardando…" }).click();
    expect(onClick).not.toHaveBeenCalled();
  });

  it("is a link when it leads somewhere", () => {
    render(
      <>
        <ButtonLink href="/avisos">Agregar un aviso</ButtonLink>
        <ButtonAnchor href="mailto:ayuda@example.com">Escribir</ButtonAnchor>
      </>,
    );
    const href = (name: string) =>
      screen.getByRole("link", { name }).getAttribute("href");
    expect(href("Agregar un aviso")).toBe("/avisos");
    expect(href("Escribir")).toBe("mailto:ayuda@example.com");
  });
});
