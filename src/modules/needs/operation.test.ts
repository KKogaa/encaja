import { describe, expect, it } from "vitest";
import { isMismatched, mismatchQuestion, toPurchaseDraft } from "./operation";

const budget = { maxMonthly: 2000, currency: "PEN", priority: "must" } as const;

describe("a budget that doesn't match the operation", () => {
  it("is a monthly amount to buy or a total price to rent", () => {
    expect(isMismatched("buy", "month")).toBe(true);
    expect(isMismatched("rent", "total")).toBe(true);
    expect(isMismatched("buy", "total")).toBe(false);
    expect(isMismatched("rent", undefined)).toBe(false);
  });

  it("is asked about, saying whether the operation was stated", () => {
    expect(mismatchQuestion("buy", true, budget)).toMatch(/^Dijiste comprar/);
    expect(mismatchQuestion("rent", false, budget)).toMatch(
      /^Elegiste alquilar/,
    );
  });
});

describe("toPurchaseDraft", () => {
  it("turns the amount into a total price and leaves out rental needs", () => {
    const { draft, ignored } = toPurchaseDraft({
      draft: {
        budget,
        homeKind: "room",
        furnished: { priority: "must" },
        petsAllowed: { priority: "must" },
      },
      ignored: [],
    });

    expect(draft).toEqual({
      operation: "buy",
      budget: { maxTotal: 2000, currency: "PEN", priority: "must" },
      petsAllowed: { priority: "must" },
    });
    expect(ignored).toEqual(["una habitación", "amoblado"]);
  });

  it("keeps the place", () => {
    const near = {
      place: "parque-inventado",
      name: "Parque Inventado",
      maxMeters: 1_000,
      priority: "must" as const,
    };

    expect(
      toPurchaseDraft({ draft: { budget, near }, ignored: [] }).draft.near,
    ).toEqual(near);
  });
});
