import { describe, expect, it } from "vitest";
import { nothingStated } from "./correct-facts";
import { formValues, parseFormValues } from "./form-values";
import type { Facts } from "./schema";

const room: Facts = {
  ...nothingStated,
  rent: { amount: 900, currency: "PEN" },
  district: "Lince",
  homeKind: "private_room",
  bathroom: "shared",
  minimumStayMonths: 6,
  tenantPreference: "solo estudiantes",
};

describe("parseFormValues", () => {
  it("keeps the facts the form does not show", () => {
    const values = { ...formValues(room), rent: "950" };

    expect(parseFormValues(values, room)).toEqual({
      facts: { ...room, rent: { amount: 950, currency: "PEN" } },
    });
  });

  it("clears a fact the form shows", () => {
    const values = { ...formValues(room), district: "" };

    expect(parseFormValues(values, room)).toMatchObject({
      facts: { district: null, homeKind: "private_room" },
    });
  });

  it("never keeps bedrooms for a room", () => {
    const values = { ...formValues(room), bedrooms: "3" };

    expect(parseFormValues(values, room)).toMatchObject({
      facts: { bedrooms: null },
    });
  });

  it("leaves the room facts of a new listing unknown", () => {
    const values = { ...formValues(), rent: "900", bedrooms: "2" };

    expect(parseFormValues(values)).toEqual({
      facts: {
        ...nothingStated,
        rent: { amount: 900, currency: null },
        bedrooms: 2,
      },
    });
  });
});
