import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import NotFound from "./not-found";

describe("not found page", () => {
  it("says in Spanish that the page is missing and leads home", () => {
    render(<NotFound />);

    expect(
      screen.getByRole("heading", { name: "No encontramos esta página" }),
    ).toBeDefined();
    expect(
      screen.getByText("El enlace está mal escrito o la página ya no existe."),
    ).toBeDefined();
    expect(
      screen.getByRole("link", { name: "Ir al inicio" }).getAttribute("href"),
    ).toBe("/");
  });
});
