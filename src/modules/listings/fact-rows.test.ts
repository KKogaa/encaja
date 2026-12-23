import { describe, expect, it } from "vitest";
import { factRows } from "./fact-rows";

const nothingStated = {
  rent: null,
  maintenance: null,
  areaM2: null,
  bedrooms: null,
  district: null,
};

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
    });
  });

  it("does not take a studio or an included fee for a missing fact", () => {
    expect(values({ bedrooms: 0, maintenance: "included" })).toMatchObject({
      Dormitorios: "monoambiente",
      Mantenimiento: "incluido",
    });
  });
});
