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

describe("a place in a search", () => {
  const near = { place: "parque-inventado", name: "Parque Inventado" };
  const { budget } = required;

  it("is 1 km and a must unless another is stated", () => {
    expect(
      needsSchema.parse({ budget, near: { ...near, maxMeters: 1_000 } }),
    ).toMatchObject({ near: { maxMeters: 1_000, priority: "must" } });
    expect(needsSchema.parse({ budget, near })).toMatchObject({
      near: { maxMeters: 1_000, priority: "must" },
    });
  });

  it.each([200, 5_000])("accepts %i m", (maxMeters) => {
    expect(
      needsSchema.safeParse({ budget, near: { ...near, maxMeters } }).success,
    ).toBe(true);
  });

  it.each([199, 5_001, 600.5])("rejects %d m", (maxMeters) => {
    expect(
      needsSchema.safeParse({ budget, near: { ...near, maxMeters } }).success,
    ).toBe(false);
  });

  it("stands in for the district, but one of them is required", () => {
    const { districts, ...buying } = purchase;

    expect(purchaseNeedsSchema.safeParse({ ...buying, near }).success).toBe(
      true,
    );
    expect(
      purchaseNeedsSchema.safeParse({ ...buying, near, districts }).success,
    ).toBe(true);
    expect(purchaseNeedsSchema.safeParse(buying).success).toBe(false);
    expect(needsSchema.safeParse({ budget }).error?.issues[0]?.path).toEqual([
      "districts",
    ]);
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
