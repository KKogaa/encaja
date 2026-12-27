import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MortgageEstimate } from "./mortgage-estimate";

function show() {
  return render(<MortgageEstimate price={145000} currency="USD" />);
}

function calculate(downPayment: string) {
  fireEvent.change(screen.getByLabelText("Cuota inicial"), {
    target: { value: downPayment },
  });
  fireEvent.click(screen.getByRole("button", { name: "Calcular cuota" }));
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-26T12:00:00Z") });
  vi.stubEnv("NEXT_PUBLIC_MORTGAGE_RATE_USD", "9");
  vi.stubEnv("NEXT_PUBLIC_MORTGAGE_RATE_DATE", "2026-12-19");
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("MortgageEstimate", () => {
  it("shows a referential amount with its rate, date and what it leaves out", () => {
    show();

    calculate("29,000");

    const result = screen.getByRole("status").textContent;
    expect(result).toContain("US$ 1,018 al mes, monto referencial");
    expect(result).toContain("PréstamoUS$ 116,000");
    expect(result).toContain("9.00 % anual");
    expect(result).toContain("19 dic. 2026");
    expect(result).toContain("No incluye seguro de desgravamen");
    expect(document.body.textContent).not.toMatch(/TCEA|oferta|ingreso/i);
  });

  it.each(["145000", "200,000"])(
    "refuses a down payment of %s, not lower than the price",
    (downPayment) => {
      show();

      calculate(downPayment);

      expect(screen.getByRole("alert").textContent).toBe(
        "Debe ser menor que el precio: US$ 145,000.",
      );
      expect(screen.getByRole("status").textContent).toBe("");
    },
  );

  it.each(["", "-5", "29000.50"])("asks for a whole number on %o", (typed) => {
    show();

    calculate(typed);

    expect(screen.getByRole("alert").textContent).toContain("en números");
  });

  it("drops the amount when an input changes", () => {
    show();
    calculate("29000");

    fireEvent.change(screen.getByLabelText("Plazo"), {
      target: { value: "10" },
    });

    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("shows no estimate without a rate", () => {
    vi.stubEnv("NEXT_PUBLIC_MORTGAGE_RATE_USD", "");

    show();

    expect(screen.queryByRole("button")).toBeNull();
    expect(document.body.textContent).toContain(
      "Todavía no tenemos una tasa de interés publicada",
    );
  });

  it("shows no estimate with an outdated rate", () => {
    vi.stubEnv("NEXT_PUBLIC_MORTGAGE_RATE_DATE", "2026-09-04");

    show();

    expect(screen.queryByRole("button")).toBeNull();
    expect(document.body.textContent).toContain("es del 4 set. 2026");
  });
});
