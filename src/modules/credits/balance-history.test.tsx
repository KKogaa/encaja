import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BalanceHistory } from "./balance-history";

const createdAt = new Date("2027-01-05T15:00:00Z");

describe("BalanceHistory", () => {
  afterEach(cleanup);

  it("shows the last four until asked for all of them", () => {
    const changes = ["6", "5", "4", "3", "2", "1"].map((id) => ({
      id,
      reason: "comparison" as const,
      amount: -1,
      byAssistant: false,
      createdAt,
    }));
    const { rerender } = render(<BalanceHistory changes={changes} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(4);

    fireEvent.click(screen.getByRole("button", { name: "Ver todo" }));

    expect(screen.getAllByRole("listitem")).toHaveLength(6);
    expect(screen.queryByRole("button", { name: "Ver todo" })).toBeNull();
    expect(document.activeElement).toBe(screen.getAllByRole("listitem")[4]);

    (document.activeElement as HTMLElement).blur();
    rerender(
      <BalanceHistory changes={[{ ...changes[0]!, id: "7" }, ...changes]} />,
    );
    expect(document.activeElement).toBe(document.body);
  });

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

    expect(screen.getByRole("heading", { name: "Movimientos" })).toBeTruthy();
    const rows = screen
      .getAllByRole("listitem")
      .map(({ textContent }) => textContent);
    expect(rows).toEqual([
      "Búsqueda de tu asistente · 5 ene. 2027-1",
      "Devolución · 5 ene. 2027-10",
      "Compra · 5 ene. 2027+10",
      "Búsqueda · 5 ene. 2027-1",
    ]);
  });
});
