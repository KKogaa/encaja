import { describe, expect, it } from "vitest";
import { extractoProjectSchema } from "./projects-schema";

const row = {
  code: "projects.invalid:1",
  url: "https://projects.invalid/1",
  price_from_amount: 128000,
  price_from_currency: "USD",
  area_min_m2: 48,
  area_max_m2: 96,
  bedrooms_min: 1,
  bedrooms_max: 3,
  district: "Jesús María",
  stage: "construction",
  last_seen_at: "2026-10-01T10:00:00.000Z",
};

describe("a project read from extracto", () => {
  it("keeps the from price and the ranges", () => {
    expect(extractoProjectSchema.parse(row).facts).toEqual({
      priceFrom: { amount: 128000, currency: "USD" },
      areaM2: { min: 48, max: 96 },
      bedrooms: { min: 1, max: 3 },
      district: "Jesús María",
      stage: "construction",
    });
  });

  it("leaves unstated, partial or impossible values unknown", () => {
    const project = extractoProjectSchema.parse({
      ...row,
      url: "not a link",
      price_from_amount: null,
      area_max_m2: null,
      bedrooms_min: 4,
      district: "",
      stage: "finished",
    });
    expect(project.url).toBeNull();
    expect(project.facts).toEqual({
      priceFrom: null,
      areaM2: null,
      bedrooms: null,
      district: null,
      stage: null,
    });
  });
});
