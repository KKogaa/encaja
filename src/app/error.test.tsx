import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ErrorPage from "./error";

describe("failed page", () => {
  it("announces the failure and tries again on request", () => {
    const retry = vi.fn();
    render(<ErrorPage retry={retry} />);

    expect(screen.getByRole("heading", { name: "Algo falló" })).toBeDefined();
    expect(screen.getByRole("alert").textContent).toBe(
      "No pudimos mostrar esta página.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
