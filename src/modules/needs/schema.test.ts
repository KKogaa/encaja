import { describe, expect, it } from "vitest";
import {
  needsSchema,
  operationSchema,
  purchaseNeedsSchema,
  searchNeedsSchema,
} from "./schema";

const required = {
  budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
  districts: { slugs: ["miraflores"], priority: "must" },
};

const purchase = {
  operation: "buy" as const,
  budget: {
    maxTotal: 200000,
    currency: "USD" as const,
    priority: "must" as const,
  },
  districts: { slugs: ["miraflores"], priority: "must" as const },
};

describe("needsSchema", () => {
  it("leaves unstated needs absent", () => {
    expect(needsSchema.parse(required)).toEqual(required);
  });

  it("treats saved needs without operation as rental needs", () => {
    const parsed = searchNeedsSchema.parse(required);

    expect(parsed).toEqual(required);
    expect(parsed.operation).toBeUndefined();
    expect(needsSchema.parse({ ...required, operation: "rent" })).toEqual({
      ...required,
      operation: "rent",
    });
  });

  it.each(["room", "either"])("accepts a search for %s", (homeKind) => {
    const needs = { ...required, homeKind };

    expect(needsSchema.parse(needs)).toEqual(needs);
  });

  it.each([
    ["no budget", { districts: required.districts }],
    [
      "no district",
      { ...required, districts: { slugs: [], priority: "must" } },
    ],
    ["a need without priority", { ...required, balcony: {} }],
    ["a stored whole home", { ...required, homeKind: "whole_home" }],
    ["a purchase operation", { ...required, operation: "buy" }],
    ["an unknown need", { ...required, pool: { priority: "nice" } }],
  ])("rejects %s", (_, value) => {
    expect(needsSchema.safeParse(value).success).toBe(false);
  });
});

describe("purchaseNeedsSchema", () => {
  it("parses a purchase need with maxTotal, currency, and optional criteria", () => {
    const full = {
      ...purchase,
      bedrooms: { min: 2, priority: "must" as const },
      areaM2: { min: 80, priority: "nice" as const },
      balcony: { priority: "nice" as const },
      parking: { priority: "must" as const },
      petsAllowed: { priority: "nice" as const },
      furnished: { priority: "nice" as const },
    };

    expect(purchaseNeedsSchema.parse(full)).toEqual(full);
    expect(searchNeedsSchema.parse(purchase)).toEqual(purchase);
    expect(operationSchema.options).toEqual(["rent", "buy"]);
  });

  it.each([
    ["rental budget maxMonthly", { ...purchase, budget: required.budget }],
    [
      "non-positive maxTotal",
      { ...purchase, budget: { ...purchase.budget, maxTotal: 0 } },
    ],
    [
      "missing operation",
      { budget: purchase.budget, districts: purchase.districts },
    ],
    ["rent operation", { ...purchase, operation: "rent" }],
    ["homeKind", { ...purchase, homeKind: "room" }],
    ["fridge", { ...purchase, fridge: { priority: "nice" } }],
  ])("rejects %s", (_, value) => {
    expect(purchaseNeedsSchema.safeParse(value).success).toBe(false);
  });
});
