import { describe, expect, it } from "vitest";
import {
  assistantHomeTitle,
  rentalHeading,
  saleHeading,
  tidyStreet,
  withDistrictAndPrice,
} from "./home-title";

const nbsp = "\u00a0";

const baseRental = {
  homeKind: "whole_home" as const,
  district: "San Isidro",
  bedrooms: 2,
  areaM2: 78,
};

const baseSale = {
  propertyType: "apartment" as const,
  district: "San Isidro",
  bedrooms: 3,
  areaM2: 95,
  builtAreaM2: null,
  address: null,
};

describe("tidyStreet", () => {
  it.each([
    ["CA. LOS TILOS 245", "San Isidro", "Calle Los Tilos 245"],
    [
      "ALT CDRA 6 DE AV LAS CASUARINAS",
      "San Isidro",
      "Av. Las Casuarinas, cuadra 6",
    ],
    ["av. el sauce Este 1XX", "San Isidro", "Av. El Sauce Este 1XX"],
    ["Av. Los Olmos 1050 dpto 502", "San Isidro", "Av. Los Olmos 1050"],
    ["JR LAS RETAMAS 310, SAN ISIDRO", "San Isidro", "Jr. Las Retamas 310"],
    ["Pje. La Floresta N° 120 int. B", "San Isidro", "Pasaje La Floresta 120"],
    [
      "malecon de la reserva nro. 450 piso 3",
      "Miraflores",
      "Malecón De la Reserva 450",
    ],
    ["Calle Los Olivos 200; ref parque", "San Isidro", "Calle Los Olivos 200"],
    ["Av. Pardo 120 (frente al parque)", "Miraflores", "Av. Pardo 120"],
    ["Av. Larco 345 - cerca al óvalo", "Miraflores", "Av. Larco 345"],
    ["Calle Las Flores 100 of. 301", "San Isidro", "Calle Las Flores 100"],
    ["Alameda Los Cóndores 120", "Surco", "Alameda Los Cóndores 120"],
    ["Calle Las Oficinas 120", "San Isidro", "Calle Las Oficinas 120"],
    ["Av. Arequipa N°1234", "Lince", "Av. Arequipa 1234"],
    ["Av. Larco cdra. 6", "Miraflores", "Av. Larco, cuadra 6"],
    ["Av. Larco, cdra. 6", "Miraflores", "Av. Larco, cuadra 6"],
    ["Av. Larco, cuadra 6, Miraflores", "Miraflores", "Av. Larco, cuadra 6"],
  ])("tidies %s into %s", (address, district, expected) => {
    expect(tidyStreet(address, district)).toBe(expected);
  });

  it.each([
    ["", "San Isidro"],
    [null, "San Isidro"],
    ["SAN ISIDRO", "San Isidro"],
    ["san isidro", "San Isidro"],
    ["cerca al parque", "San Isidro"],
    ["Frente al óvalo Gutiérrez", "Miraflores"],
    ["Espalda del supermercado", "San Isidro"],
    ["Al costado de la estación", "San Isidro"],
    ["Altura del parque central", "San Isidro"],
    ["Entre Av. Uno y Av. Dos", "San Isidro"],
    ["Esquina con Los Robles", "San Isidro"],
    ["Zona financiera", "San Isidro"],
    ["Ref: frente a la clínica", "San Isidro"],
    ["12 AB 34", "San Isidro"],
    ["Av. 123456", "San Isidro"],
    [
      "Avenida de los Libertadores de la Independencia del Peru 1234",
      "San Isidro",
    ],
  ])("rejects unusable address %s", (address, district) => {
    expect(tidyStreet(address, district)).toBeNull();
  });
});

describe("rentalHeading", () => {
  it("leads with the street and moves district and size below", () => {
    expect(rentalHeading(baseRental, "CA. LOS TILOS 245")).toEqual({
      title: "Depa en Calle Los Tilos 245",
      line: `San Isidro · 2${nbsp}dormitorios · 78${nbsp}m²`,
      short: "Calle Los Tilos 245",
      shortBelow: "Depa en San Isidro",
      from: "street",
    });
  });

  it("falls back to size when no street is usable", () => {
    expect(
      rentalHeading({ ...baseRental, areaM2: 85 }, "cerca al parque"),
    ).toEqual({
      title: `Depa de 2${nbsp}dormitorios, 85${nbsp}m²`,
      line: "San Isidro",
      short: `2${nbsp}dorm., 85${nbsp}m²`,
      shortBelow: "Depa en San Isidro",
      from: "size",
    });
  });

  it("formats single size values and studios", () => {
    expect(
      rentalHeading({ ...baseRental, bedrooms: 1, areaM2: null }).title,
    ).toBe(`Depa de 1${nbsp}dormitorio`);
    expect(
      rentalHeading({ ...baseRental, bedrooms: null, areaM2: 60 }).title,
    ).toBe(`Depa de 60${nbsp}m²`);
    expect(
      rentalHeading({ ...baseRental, bedrooms: 0, areaM2: 32 }).title,
    ).toBe(`Monoambiente de 32${nbsp}m²`);
    expect(
      rentalHeading({ ...baseRental, bedrooms: 0, areaM2: null }).title,
    ).toBe("Monoambiente");
  });

  it("falls back to kind and district when neither street nor size is stated", () => {
    expect(
      rentalHeading({ ...baseRental, bedrooms: null, areaM2: null }),
    ).toEqual({
      title: "Depa entero en San Isidro",
      line: null,
      short: "Depa entero",
      shortBelow: "San Isidro",
      from: "fallback",
    });
    expect(
      rentalHeading({
        homeKind: "whole_home",
        district: null,
        bedrooms: null,
        areaM2: null,
      }),
    ).toEqual({
      title: "Depa entero, distrito no indicado",
      line: null,
      short: "Depa entero",
      shortBelow: "Distrito no indicado",
      from: "fallback",
    });
  });

  it("never uses bedrooms for rooms", () => {
    expect(
      rentalHeading(
        {
          homeKind: "private_room",
          district: "San Isidro",
          bedrooms: 3,
          areaM2: null,
        },
        "JR LAS RETAMAS 310",
      ),
    ).toEqual({
      title: "Habitación privada en Jr. Las Retamas 310",
      line: "San Isidro",
      short: "Jr. Las Retamas 310",
      shortBelow: "Habitación privada en San Isidro",
      from: "street",
    });

    expect(
      rentalHeading({
        homeKind: "private_room",
        district: "San Isidro",
        bedrooms: 3,
        areaM2: 14,
      }),
    ).toEqual({
      title: `Habitación privada de 14${nbsp}m²`,
      line: "San Isidro",
      short: `14${nbsp}m²`,
      shortBelow: "Habitación privada en San Isidro",
      from: "size",
    });

    expect(
      rentalHeading({
        homeKind: "shared_room",
        district: "Miraflores",
        bedrooms: 2,
        areaM2: null,
      }),
    ).toEqual({
      title: "Habitación compartida en Miraflores",
      line: null,
      short: "Habitación compartida",
      shortBelow: "Miraflores",
      from: "fallback",
    });
  });

  it("uses comma phrasing when home kind is not stated", () => {
    expect(rentalHeading({ ...baseRental, homeKind: null })).toEqual({
      title: `Tipo por confirmar, 2${nbsp}dormitorios, 78${nbsp}m²`,
      line: "San Isidro",
      short: `2${nbsp}dorm., 78${nbsp}m²`,
      shortBelow: "Tipo por confirmar en San Isidro",
      from: "size",
    });

    expect(
      rentalHeading(
        { ...baseRental, homeKind: "shared_unclear" },
        "CA. LOS TILOS 245",
      ).title,
    ).toBe("Tipo por confirmar en Calle Los Tilos 245");
  });
});

describe("saleHeading", () => {
  it("shows total or built area with the right suffix", () => {
    expect(
      saleHeading({ ...baseSale, address: "CALLE LOS FRESNOS 520" }),
    ).toEqual({
      title: "Depa en Calle Los Fresnos 520",
      line: `San Isidro · 3${nbsp}dormitorios · 95${nbsp}m² totales`,
      short: "Calle Los Fresnos 520",
      shortBelow: "Depa en San Isidro",
      from: "street",
    });

    expect(
      saleHeading({
        ...baseSale,
        propertyType: "house",
        bedrooms: 4,
        areaM2: null,
        builtAreaM2: 180,
      }),
    ).toEqual({
      title: `Casa de 4${nbsp}dormitorios, 180${nbsp}m² construidos`,
      line: "San Isidro",
      short: `4${nbsp}dorm., 180${nbsp}m²`,
      shortBelow: "Casa en San Isidro",
      from: "size",
    });
  });

  it("omits the street for assistants", () => {
    const heading = saleHeading(
      { ...baseSale, address: "CALLE LOS FRESNOS 520" },
      { includeStreet: false },
    );
    expect(heading.from).toBe("size");
    expect(assistantHomeTitle(heading)).toBe(
      `Depa de 3${nbsp}dormitorios, 95${nbsp}m² totales. San Isidro`,
    );
  });

  it("falls back to property type and district", () => {
    expect(
      saleHeading({
        ...baseSale,
        propertyType: "house",
        bedrooms: null,
        areaM2: null,
        builtAreaM2: null,
      }),
    ).toEqual({
      title: "Casa en San Isidro",
      line: null,
      short: "Casa",
      shortBelow: "San Isidro",
      from: "fallback",
    });
  });
});

describe("formatting helpers", () => {
  it("adds district only when the title does not already say it", () => {
    const withSize = rentalHeading({ ...baseRental, areaM2: 85 });
    expect(withDistrictAndPrice(withSize, "San Isidro", "S/ 2,500")).toBe(
      `Depa de 2${nbsp}dormitorios, 85${nbsp}m² · San Isidro · S/ 2,500`,
    );

    const fallback = rentalHeading({
      ...baseRental,
      bedrooms: null,
      areaM2: null,
    });
    expect(withDistrictAndPrice(fallback, "San Isidro", "S/ 2,500")).toBe(
      "Depa entero en San Isidro · S/ 2,500",
    );
  });

  it("formats assistant titles without a street", () => {
    expect(assistantHomeTitle(rentalHeading(baseRental))).toBe(
      `Depa de 2${nbsp}dormitorios, 78${nbsp}m². San Isidro`,
    );
    expect(
      assistantHomeTitle(
        rentalHeading({ ...baseRental, bedrooms: null, areaM2: null }),
      ),
    ).toBe("Depa entero en San Isidro");
  });
});
