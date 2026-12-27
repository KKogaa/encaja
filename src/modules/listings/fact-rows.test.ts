import { describe, expect, it } from "vitest";
import { nothingStated } from "./correct-facts";
import { factRows, roomFactEntries } from "./fact-rows";

function values(facts: Partial<Parameters<typeof factRows>[0]>) {
  return Object.fromEntries(
    factRows({ ...nothingStated, ...facts }).map(({ label, value }) => [
      label,
      value,
    ]),
  );
}

describe("factRows", () => {
  it("reads every absent fact as not stated", () => {
    expect(values({})).toEqual({
      "Alquiler al mes": "no indicado",
      Mantenimiento: "no indicado",
      Área: "no indicado",
      Dormitorios: "no indicado",
      Distrito: "no indicado",
      "Balcón, estacionamiento, mascotas, equipamiento": "no indicado",
    });
  });

  it("gives each stated feature a row and the rest one shared row", () => {
    const rows = values({ petsAllowed: false, balcony: true });

    expect(rows).toMatchObject({
      Balcón: "Sí",
      Mascotas: "No",
      "Estacionamiento, equipamiento": "no indicado",
    });
    expect(Object.keys(rows)).toHaveLength(8);
  });

  it("puts the stated equipment in one row and names the rest", () => {
    const facts = { ...nothingStated, furnished: true, washingMachine: false };

    expect(factRows(facts).slice(-2)).toMatchObject([
      { label: "Balcón, estacionamiento, mascotas, refrigeradora" },
      {
        label: "Equipamiento",
        value: "Amoblado, sin lavadora",
        lines: ["Amoblado", "Sin lavadora"],
      },
    ]);
  });

  it("gives a room its fridge and washing machine as separate facts", () => {
    const facts = { ...nothingStated, fridge: true, washingMachine: false };

    expect(roomFactEntries(facts)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: "Refrigeradora", value: "Sí" }),
        expect.objectContaining({ label: "Lavadora", value: "No" }),
      ]),
    );
  });

  it("does not take a studio or an included fee for a missing fact", () => {
    expect(values({ bedrooms: 0, maintenance: "included" })).toMatchObject({
      Dormitorios: "monoambiente",
      Mantenimiento: "incluido",
    });
  });
});
