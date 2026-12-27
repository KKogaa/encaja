import { afterEach, describe, expect, it, vi } from "vitest";
import { mortgageRate } from "./rate";

function configure(pen: string, usd: string, date: string) {
  vi.stubEnv("NEXT_PUBLIC_MORTGAGE_RATE_PEN", pen);
  vi.stubEnv("NEXT_PUBLIC_MORTGAGE_RATE_USD", usd);
  vi.stubEnv("NEXT_PUBLIC_MORTGAGE_RATE_DATE", date);
}

afterEach(() => vi.unstubAllEnvs());

describe("mortgageRate", () => {
  it("takes the rate of the price's currency", () => {
    configure("8.5", "7.25", "2026-12-01");

    expect(mortgageRate("PEN", "2026-12-10")).toEqual({
      status: "current",
      annualRate: 8.5,
      date: "2026-12-01",
    });
    expect(mortgageRate("USD", "2026-12-10")).toMatchObject({
      annualRate: 7.25,
    });
  });

  it("accepts a rate 45 days old and no older", () => {
    configure("8.5", "7.25", "2026-10-01");

    expect(mortgageRate("PEN", "2026-11-15").status).toBe("current");
    expect(mortgageRate("PEN", "2026-11-16")).toEqual({
      status: "outdated",
      date: "2026-10-01",
    });
  });

  it("takes the age limit from the configuration", () => {
    configure("8.5", "7.25", "2026-10-01");
    vi.stubEnv("NEXT_PUBLIC_MORTGAGE_RATE_MAX_AGE_DAYS", "60");

    expect(mortgageRate("PEN", "2026-11-30").status).toBe("current");
    expect(mortgageRate("PEN", "2026-12-01").status).toBe("outdated");
  });

  it.each([
    ["", "2026-12-01"],
    ["0", "2026-12-01"],
    ["abc", "2026-12-01"],
    ["8.5", ""],
    ["8.5", "01/12/2026"],
    ["8.5", "2026-12-11"],
  ])("has no rate for %o dated %o", (rate, date) => {
    configure(rate, rate, date);

    expect(mortgageRate("PEN", "2026-12-10")).toEqual({ status: "missing" });
  });
});
