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

  it("says it is busy, keeps its text and does nothing", () => {
    const onClick = vi.fn();
    render(
      <Button type="button" busy onClick={onClick}>
        Comparando…
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Comparando…" });
    button.click();

    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button).toHaveProperty("disabled", true);
    expect(onClick).not.toHaveBeenCalled();
  });

  it.each([
    ["primary", "bg-action"],
    ["secondary", "bg-card"],
    ["quiet", "text-primary"],
    ["danger", "bg-danger"],
    ["danger-quiet", "text-danger"],
  ] as const)("looks %s", (kind, look) => {
    render(<Button kind={kind}>Listo</Button>);

    expect(screen.getByRole("button").className).toContain(look);
  });

  it("is shorter when small", () => {
    render(<Button size="small">Listo</Button>);

    expect(screen.getByRole("button").className).toContain("min-h-11.5");
  });
});
