import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ErrorNotice, WaitNotice } from "./notice";

describe("notice", () => {
  it("announces a failure", () => {
    render(<ErrorNotice>No pudimos guardar.</ErrorNotice>);
    expect(screen.getByRole("alert").textContent).toBe("No pudimos guardar.");
  });

  it("keeps the role the screen gives to what needs the person", () => {
    render(<WaitNotice role="status">Falta un pago.</WaitNotice>);
    expect(screen.getByRole("status").textContent).toBe("Falta un pago.");
  });
});
