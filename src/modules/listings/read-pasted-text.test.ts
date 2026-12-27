// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nothingStated } from "./correct-facts";
import { readPastedText } from "./read-pasted-text";

const answer = vi.fn();
vi.mock("@/server/ai/ask-model", () => ({ askModel: () => answer() }));
vi.mock("@/modules/districts/data", () => ({ listDistricts: async () => [] }));

beforeEach(() => answer.mockReset());

const unstated = {
  ...nothingStated,
  salePrice: null,
  unlabeledPrice: null,
  propertyType: null,
  totalAreaM2: null,
  builtAreaM2: null,
  ageYears: null,
  saleCondition: null,
};
const salePrice = { amount: 142000, currency: "USD" };
const rent = { amount: 2300, currency: "PEN" };

describe("readPastedText with a home for sale", () => {
  it("reads a sale with its total price and no rent", async () => {
    answer.mockResolvedValue({
      ...unstated,
      offer: "sale",
      salePrice,
      district: "Lince",
      builtAreaM2: 78,
    });

    const read = await readPastedText("Vendo depa en Lince, US$ 142,000");

    expect(read).toMatchObject({
      status: "read_sale",
      listing: { facts: { salePrice, district: "Lince", builtAreaM2: 78 } },
    });
    expect(JSON.stringify(read)).not.toContain('"rent"');
  });

  it("asks which one when the advert offers both, each with its price", async () => {
    answer.mockResolvedValue({
      ...unstated,
      offer: "both",
      rent,
      salePrice,
      district: "Lince",
    });

    expect(await readPastedText("Vendo o alquilo en Lince")).toMatchObject({
      status: "choose",
      reason: "both",
      rental: { facts: { rent } },
      sale: { facts: { salePrice } },
    });
  });

  it("asks what an unlabelled price is instead of guessing", async () => {
    answer.mockResolvedValue({
      ...unstated,
      offer: "unclear",
      unlabeledPrice: salePrice,
      district: "Lince",
    });

    expect(await readPastedText("Depa en Lince, US$ 142,000")).toMatchObject({
      status: "choose",
      reason: "unclear",
      rental: { facts: { rent: salePrice } },
      sale: { facts: { salePrice } },
    });
  });
});

describe("readPastedText", () => {
  it("keeps the features the text states", async () => {
    const facts = { ...nothingStated, areaM2: 60, petsAllowed: false };
    answer.mockResolvedValue({ offer: "rental", ...facts });

    expect(await readPastedText("60 m2, no se aceptan mascotas")).toMatchObject(
      { status: "read", listing: { facts } },
    );
  });

  it("does not take features alone for a listing", async () => {
    answer.mockResolvedValue({
      offer: "rental",
      ...nothingStated,
      balcony: true,
      furnished: true,
    });

    expect(await readPastedText("Amoblado y con balcón")).toEqual({
      status: "rejected",
      reason: "no_facts",
    });
  });

  it("saves rooms without bedrooms and keeps shared_unclear", async () => {
    const privateRoom = {
      ...nothingStated,
      homeKind: "private_room" as const,
      rent: { amount: 950, currency: "PEN" as const },
      bedrooms: 3,
      district: "San Isidro",
    };
    answer.mockResolvedValue({ offer: "rental", ...privateRoom });

    expect(
      await readPastedText("Alquilo habitación privada en San Isidro, S/ 950"),
    ).toMatchObject({
      status: "read",
      listing: { facts: { homeKind: "private_room", bedrooms: null } },
    });

    const unclear = {
      ...nothingStated,
      homeKind: "shared_unclear" as const,
      rent: { amount: 800, currency: "PEN" as const },
      district: "Lince",
    };
    answer.mockResolvedValue({ offer: "rental", ...unclear });

    expect(
      await readPastedText("Comparto depa en Lince, S/ 800"),
    ).toMatchObject({
      status: "read",
      listing: { facts: { homeKind: "shared_unclear", bedrooms: null } },
    });
  });

  it("keeps whole_home bedrooms when the text counts rooms or mentions a service room", async () => {
    const whole = {
      ...nothingStated,
      homeKind: "whole_home" as const,
      rent: { amount: 2800, currency: "PEN" as const },
      bedrooms: 3,
      district: "Miraflores",
    };
    answer.mockResolvedValue({ offer: "rental", ...whole });

    expect(
      await readPastedText(
        "Depa de 3 habitaciones con cuarto de servicio en Miraflores, S/ 2,800",
      ),
    ).toMatchObject({
      status: "read",
      listing: { facts: { homeKind: "whole_home", bedrooms: 3 } },
    });
  });

  it("keeps the fridge and washing machine that the text states", async () => {
    const facts = {
      ...nothingStated,
      areaM2: 60,
      fridge: true,
      washingMachine: false,
    };
    answer.mockResolvedValue({ offer: "rental", ...facts });

    expect(
      await readPastedText("60 m2, con refrigeradora, sin lavadora"),
    ).toMatchObject({ status: "read", listing: { facts } });
  });
});
