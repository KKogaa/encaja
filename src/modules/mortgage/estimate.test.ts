import { describe, expect, it } from "vitest";
import { estimateMortgage } from "./estimate";

describe("estimateMortgage", () => {
  it("pays the loan in equal months at the effective annual rate", () => {
    const { loan, monthly } = estimateMortgage({
      price: 145000,
      downPayment: 29000,
      years: 20,
      annualRate: 9,
    });
    const monthlyRate = 1.09 ** (1 / 12) - 1;

    let balance = loan;
    for (let month = 0; month < 240; month += 1)
      balance = balance * (1 + monthlyRate) - monthly;

    expect(loan).toBe(116000);
    expect(Math.round(monthly)).toBe(1018);
    expect(balance).toBeCloseTo(0, 6);
  });
});
