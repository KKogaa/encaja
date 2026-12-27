import { describe, expect, it } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import { readRows } from "./read-rows";

const header =
  "codigo,enlace,alquiler,moneda,mantenimiento,moneda_mantenimiento,area_m2,dormitorios,distrito";

function read(...rows: string[]) {
  const result = readRows([header, ...rows].join("\r\n"), (name) => name);
  if (result.status !== "read") throw new Error(result.message);
  return result;
}

describe("readRows", () => {
  it("reads what a row states", () => {
    const { listings, errors } = read(
      "A-1,https://agencia.example/a-1,2500,pen,incluido,,70.5,2,Lince",
      'A-2,,900,USD,300,PEN,,0,"Jesús María"',
    );

    expect(errors).toEqual([]);
    expect(listings).toEqual([
      {
        code: "A-1",
        url: "https://agencia.example/a-1",
        facts: {
          ...nothingStated,
          rent: { amount: 2500, currency: "PEN" },
          maintenance: "included",
          areaM2: 70.5,
          bedrooms: 2,
          district: "Lince",
        },
      },
      {
        code: "A-2",
        url: null,
        facts: {
          ...nothingStated,
          rent: { amount: 900, currency: "USD" },
          maintenance: { amount: 300, currency: "PEN" },
          areaM2: null,
          bedrooms: 0,
          district: "Jesús María",
        },
      },
    ]);
  });

  it("leaves what a row does not state unknown", () => {
    const { listings } = read("A-1,,2500,,,,,,");

    expect(listings[0]?.facts).toEqual({
      ...nothingStated,
      rent: { amount: 2500, currency: null },
    });
  });

  it("reads the optional yes or no columns", () => {
    const result = readRows(
      [
        "codigo,alquiler,balcon,estacionamiento,mascotas,amoblado,refrigeradora,lavadora",
        "A,2500,si,NO,,no,si,NO",
        "B,2500,,,solo gatos,,,",
        "C,2500,,,,,tal vez,",
      ].join("\n"),
      (name) => name,
    );

    expect(result).toMatchObject({
      listings: [
        {
          code: "A",
          facts: {
            balcony: true,
            parking: false,
            petsAllowed: null,
            furnished: false,
            fridge: true,
            washingMachine: false,
          },
        },
      ],
      errors: [
        { row: 3, message: "mascotas: escribe si o no." },
        { row: 4, message: "refrigeradora: escribe si o no." },
      ],
      ignoredColumns: [],
    });
  });

  it("leaves refrigeradora and lavadora unknown when the file omits them", () => {
    const result = readRows(
      ["codigo,alquiler,balcon", "A,2500,si"].join("\n"),
      (name) => name,
    );

    expect(result).toMatchObject({
      listings: [
        {
          code: "A",
          facts: { balcony: true, fridge: null, washingMachine: null },
        },
      ],
      errors: [],
      ignoredColumns: [],
    });
  });

  it("reads the optional columns of a room and drops its bedrooms", () => {
    const result = readRows(
      [
        "codigo,dormitorios,tipo,bano,servicios_incluidos,estadia_minima_meses,ocupantes_maximo,convivientes,para_quien",
        "A,3,cuarto_privado,Compartido,todos,6,1,0,Solo mujeres",
        "B,3,cuarto_compartido,privado,algunos,,,,indistinto",
        "C,3,compartido,,ninguno,,,,",
        "D,3,entero,,,,,,",
        "E,3,,,,,,,",
      ].join("\n"),
      (name) => name,
    );

    expect(result).toMatchObject({ errors: [], ignoredColumns: [] });
    expect("listings" in result && result.listings).toEqual([
      {
        code: "A",
        url: null,
        facts: {
          ...nothingStated,
          homeKind: "private_room",
          bathroom: "shared",
          billsIncluded: "all",
          minimumStayMonths: 6,
          maxOccupants: 1,
          currentHousemates: 0,
          tenantPreference: "solo mujeres",
        },
      },
      {
        code: "B",
        url: null,
        facts: {
          ...nothingStated,
          homeKind: "shared_room",
          bathroom: "private",
          billsIncluded: "some",
          tenantPreference: "indistinto",
        },
      },
      {
        code: "C",
        url: null,
        facts: {
          ...nothingStated,
          homeKind: "shared_unclear",
          billsIncluded: "none",
        },
      },
      {
        code: "D",
        url: null,
        facts: { ...nothingStated, homeKind: "whole_home", bedrooms: 3 },
      },
      { code: "E", url: null, facts: { ...nothingStated, bedrooms: 3 } },
    ]);
  });

  it.each([
    ["tipo", "cuarto", "tipo: usa entero, cuarto_privado, "],
    ["bano", "si", "bano: usa privado, compartido."],
    ["servicios_incluidos", "si", "servicios_incluidos: usa todos, "],
    ["estadia_minima_meses", "0", "estadia_minima_meses: escribe un número"],
    ["ocupantes_maximo", "dos", "ocupantes_maximo: escribe un número"],
    ["convivientes", "1.5", "convivientes: escribe un número entero, 0"],
    ["para_quien", "familias", "para_quien: usa mujeres, solo mujeres, "],
  ])("rejects a row whose %s is %j", (column, value, message) => {
    const result = readRows(
      `codigo,alquiler,${column}\nA,950,${value}\nB,950,`,
      (name) => name,
    );

    expect(result).toMatchObject({
      listings: [{ code: "B" }],
      errors: [{ row: 2, message: expect.stringContaining(message) }],
    });
  });

  it.each([
    [",,2500,PEN,,,,,Lince", /codigo/],
    ["987654321,,2500,PEN,,,,,Lince", /codigo/],
    ["B,javascript:alert(1),2500,PEN,,,,,", /enlace/],
    ["B,ftp://agencia.example/b,2500,PEN,,,,,", /enlace/],
    ["B,https://wa.me/51987654321,2500,PEN,,,,,", /enlace/],
    ["B,,2.500,PEN,,,,,", /alquiler/],
    ['B,,"2,500",PEN,,,,,', /alquiler/],
    ["B,,0,PEN,,,,,", /mayor que 0/],
    ["B,,2500,soles,,,,,", /moneda/],
    ["B,,2500,PEN,no sé,,,,", /mantenimiento/],
    ["B,,2500,PEN,,,,dos,", /dormitorios/],
    ["B,,2,500,PEN,,,,,", /columnas/],
    ["B,,,,,,,,", /ningún dato/],
  ])("lists why the row %j is invalid and keeps the rest", (row, message) => {
    const { listings, errors } = read(row, "A,,2500,PEN,,,,,Lince");

    expect(listings.map(({ code }) => code)).toEqual(["A"]);
    expect(errors).toEqual([
      { row: 2, message: expect.stringMatching(message) },
    ]);
  });

  it("rejects every row that repeats a code", () => {
    const { listings, errors } = read("A,,2500,PEN,,,,,", "A,,2600,PEN,,,,,");

    expect(listings).toEqual([]);
    expect(errors.map(({ row }) => row)).toEqual([2, 3]);
  });

  it("rejects a code repeated by an invalid row", () => {
    const { listings, errors } = read("A,,2500,PEN,,,,,", "A,,caro,PEN,,,,,");

    expect(listings).toEqual([]);
    expect(errors.map(({ row }) => row)).toEqual([2, 3]);
  });

  it("drops contacts and names the columns it does not read", () => {
    const result = readRows(
      "\uFEFFcodigo,distrito,telefono\nA,Lince 987654321,987654321\n\n",
      (name) => name,
    );

    expect(result).toMatchObject({
      listings: [{ facts: { district: "Lince [teléfono]" } }],
      ignoredColumns: ["telefono"],
    });
    expect(JSON.stringify(result)).not.toContain("987654321");
  });

  it.each([
    ["alquiler\n2500", /codigo/],
    ["codigo,codigo\nA,B", /repetidas/],
    ['codigo,distrito\nA,"Lince', /comillas/],
  ])("does not read the file %j", (text, message) => {
    expect(readRows(text, (name) => name)).toEqual({
      status: "unreadable",
      message: expect.stringMatching(message),
    });
  });
});
