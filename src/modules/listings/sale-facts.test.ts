import { describe, expect, it } from "vitest";
import { saleFactsSchema } from "./sale-facts";

const validSale = {
  propertyType: "apartment" as const,
  salePrice: { amount: 185000, currency: "USD" as const },
  maintenance: { amount: 350, currency: "PEN" as const },
  areaM2: 92,
  builtAreaM2: 80,
  ageYears: 5,
  saleCondition: "resale" as const,
  bedrooms: 3,
  district: "Miraflores",
  balcony: true,
  parking: true,
  petsAllowed: false,
  furnished: false,
  address: "Av. Inventada 123",
};

describe("saleFactsSchema", () => {
  it("parses valid sale facts without a rent field", () => {
    const parsed = saleFactsSchema.parse(validSale);

    expect(parsed).toEqual(validSale);
    expect("rent" in parsed).toBe(false);
  });

  it("allows included maintenance and null optional fields", () => {
    const parsed = saleFactsSchema.parse({
      ...validSale,
      propertyType: null,
      salePrice: null,
      maintenance: "included",
      areaM2: null,
      builtAreaM2: null,
      ageYears: null,
      saleCondition: null,
      bedrooms: null,
      district: null,
      balcony: null,
      parking: null,
      petsAllowed: null,
      furnished: null,
      address: null,
    });

    expect(parsed.salePrice).toBeNull();
    expect(parsed.maintenance).toBe("included");
  });

  it.each([
    ["zero sale price", { salePrice: { amount: 0, currency: "USD" } }],
    ["negative sale price", { salePrice: { amount: -10, currency: "PEN" } }],
    ["unknown currency code", { salePrice: { amount: 100, currency: "EUR" } }],
    ["invalid property type", { propertyType: "loft" }],
    ["invalid sale condition", { saleCondition: "used" }],
    ["negative age", { ageYears: -1 }],
    ["fractional bedrooms", { bedrooms: 2.5 }],
    ["district too long", { district: "x".repeat(61) }],
    ["address too long", { address: "x".repeat(201) }],
  ])("rejects %s", (_, change) => {
    expect(saleFactsSchema.safeParse({ ...validSale, ...change }).success).toBe(
      false,
    );
  });
});
