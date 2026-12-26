import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BalanceHistory } from "./balance-history";

const createdAt = new Date("2027-01-05T15:00:00Z");

describe("BalanceHistory", () => {
  it("shows the date, reason and amount of each change", () => {
    render(
      <BalanceHistory
        changes={[
          {
            id: "4",
            reason: "shortlist",
            amount: -1,
            byAssistant: true,
            createdAt,
          },
          {
            id: "3",
            reason: "refund",
            amount: -10,
            byAssistant: false,
            createdAt,
          },
          {
            id: "2",
            reason: "purchase",
            amount: 10,
            byAssistant: false,
            createdAt,
          },
          {
            id: "1",
            reason: "shortlist",
            amount: -1,
            byAssistant: false,
            createdAt,
          },
        ]}
      />,
    );

    expect(screen.getByText("Historial de créditos")).toBeTruthy();
    const rows = screen
      .getAllByRole("listitem", { hidden: true })
      .map(({ textContent }) => textContent);
    expect(rows).toEqual([
      "Búsqueda de tu asistente, 5 ene. 2027-1",
      "Devolución, 5 ene. 2027-10",
      "Compra, 5 ene. 2027+10",
      "Búsqueda, 5 ene. 2027-1",
    ]);
  });
});
