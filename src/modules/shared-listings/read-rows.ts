import { z } from "zod";
import { listingLink } from "@/modules/listings/links";
import { asRoomFacts } from "@/modules/listings/home-kind";
import { factsSchema, type Facts } from "@/modules/listings/schema";
import { currencySchema } from "@/modules/needs/schema";
import { redactContacts } from "@/server/ai/redact";
import { parseCsv } from "./csv";
import type { ImportedListing, RowError } from "./schema";

export const columns = [
  "codigo",
  "enlace",
  "alquiler",
  "moneda",
  "mantenimiento",
  "moneda_mantenimiento",
  "area_m2",
  "dormitorios",
  "distrito",
  "balcon",
  "estacionamiento",
  "mascotas",
  "amoblado",
  "refrigeradora",
  "lavadora",
  "tipo",
  "bano",
  "servicios_incluidos",
  "estadia_minima_meses",
  "ocupantes_maximo",
  "convivientes",
  "para_quien",
] as const;

type Column = (typeof columns)[number];

const homeKinds = {
  entero: "whole_home",
  cuarto_privado: "private_room",
  cuarto_compartido: "shared_room",
  compartido: "shared_unclear",
};
const bathrooms = { privado: "private", compartido: "shared" };
const bills = { todos: "all", algunos: "some", ninguno: "none" };
const tenants = factsSchema.shape.tenantPreference.unwrap().unwrap().options;

function optional<T extends z.ZodType>(schema: T) {
  return z.preprocess((cell) => cell || null, schema.nullable());
}

function decimal(column: Column) {
  return z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/, {
      error: `${column}: escribe solo el número, sin separador de miles.`,
    })
    .transform(Number);
}

function currency(column: Column) {
  return z
    .string()
    .toUpperCase()
    .pipe(
      z.enum(currencySchema.options, { error: `${column}: usa PEN o USD.` }),
    );
}

function yesOrNo(column: Column) {
  return z
    .string()
    .toLowerCase()
    .pipe(z.enum(["si", "no"], { error: `${column}: escribe si o no.` }))
    .transform((cell) => cell === "si");
}

function oneOf(column: Column, names: readonly string[]) {
  return z
    .string()
    .toLowerCase()
    .pipe(z.enum(names, { error: `${column}: usa ${names.join(", ")}.` }));
}

function codeOf(column: Column, codes: Record<string, string>) {
  return oneOf(column, Object.keys(codes)).transform((name) => codes[name]);
}

function count(column: Column, { min }: { min: number }) {
  const error = `${column}: escribe un número entero, ${min} o más.`;
  return z
    .string()
    .regex(/^\d+$/, { error })
    .transform(Number)
    .pipe(z.int({ error }).min(min, { error }));
}

function withoutContacts(text: string): boolean {
  return redactContacts(text) === text;
}

const rowSchema = z.object({
  codigo: z
    .string({ error: "codigo: falta." })
    .min(1, { error: "codigo: falta." })
    .max(64, { error: "codigo: es demasiado largo." })
    .refine(withoutContacts, {
      error: "codigo: parece un teléfono o un correo.",
    }),
  enlace: optional(
    z
      .string()
      .refine((link) => listingLink(link) !== null, {
        error: "enlace: usa un enlace http o https al aviso, sin contactos.",
      })
      .transform(listingLink),
  ),
  alquiler: optional(decimal("alquiler")),
  moneda: optional(currency("moneda")),
  mantenimiento: optional(
    z.union(
      [
        z.string().toLowerCase().pipe(z.literal("incluido")),
        decimal("mantenimiento"),
      ],
      { error: 'mantenimiento: escribe un número o "incluido".' },
    ),
  ),
  moneda_mantenimiento: optional(currency("moneda_mantenimiento")),
  area_m2: optional(decimal("area_m2")),
  dormitorios: optional(
    z
      .string()
      .regex(/^\d+$/, { error: "dormitorios: escribe un número entero." })
      .transform(Number),
  ),
  distrito: optional(
    z
      .string()
      .max(60, { error: "distrito: es demasiado largo." })
      .transform(redactContacts),
  ),
  balcon: optional(yesOrNo("balcon")),
  estacionamiento: optional(yesOrNo("estacionamiento")),
  mascotas: optional(yesOrNo("mascotas")),
  amoblado: optional(yesOrNo("amoblado")),
  refrigeradora: optional(yesOrNo("refrigeradora")),
  lavadora: optional(yesOrNo("lavadora")),
  tipo: optional(codeOf("tipo", homeKinds)),
  bano: optional(codeOf("bano", bathrooms)),
  servicios_incluidos: optional(codeOf("servicios_incluidos", bills)),
  estadia_minima_meses: optional(count("estadia_minima_meses", { min: 1 })),
  ocupantes_maximo: optional(count("ocupantes_maximo", { min: 1 })),
  convivientes: optional(count("convivientes", { min: 0 })),
  para_quien: optional(oneOf("para_quien", tenants)),
});

type Cells = z.infer<typeof rowSchema>;

function toMaintenance({ mantenimiento, moneda_mantenimiento }: Cells) {
  if (mantenimiento === "incluido") return "included";
  if (mantenimiento === null) return null;
  return { amount: mantenimiento, currency: moneda_mantenimiento };
}

function toFacts(cells: Cells, officialName: (name: string) => string) {
  const { alquiler, moneda } = cells;
  return factsSchema.safeParse({
    rent: alquiler === null ? null : { amount: alquiler, currency: moneda },
    maintenance: toMaintenance(cells),
    areaM2: cells.area_m2,
    bedrooms: cells.dormitorios,
    district: cells.distrito && officialName(cells.distrito),
    balcony: cells.balcon,
    parking: cells.estacionamiento,
    petsAllowed: cells.mascotas,
    furnished: cells.amoblado,
    fridge: cells.refrigeradora,
    washingMachine: cells.lavadora,
    homeKind: cells.tipo,
    bathroom: cells.bano,
    billsIncluded: cells.servicios_incluidos,
    minimumStayMonths: cells.estadia_minima_meses,
    maxOccupants: cells.ocupantes_maximo,
    currentHousemates: cells.convivientes,
    tenantPreference: cells.para_quien,
  });
}

function isEmpty(facts: Facts): boolean {
  return Object.values(facts).every((fact) => fact === null);
}

function rejected(issues: { message: string }[]) {
  return { message: issues.map((issue) => issue.message).join(" ") };
}

function readRow(
  header: string[],
  record: string[],
  officialName: (name: string) => string,
): ImportedListing | { message: string } {
  if (record.length !== header.length)
    return {
      message: "La fila no tiene las mismas columnas que el encabezado.",
    };
  const cells = rowSchema.safeParse(
    Object.fromEntries(header.map((name, at) => [name, record[at]])),
  );
  if (!cells.success) return rejected(cells.error.issues);
  const facts = toFacts(cells.data, officialName);
  if (!facts.success) return rejected(facts.error.issues);
  if (isEmpty(facts.data)) return { message: "La fila no tiene ningún dato." };
  return {
    code: cells.data.codigo,
    facts: asRoomFacts(facts.data),
    url: cells.data.enlace,
  };
}

export type Rows =
  | { status: "unreadable"; message: string }
  | {
      status: "read";
      listings: ImportedListing[];
      errors: RowError[];
      ignoredColumns: string[];
    };

function unreadable(message: string): Rows {
  return { status: "unreadable", message };
}

export function readRows(
  text: string,
  officialName: (name: string) => string,
): Rows {
  const records = parseCsv(text.replace(/^\uFEFF/, ""));
  if (!records) return unreadable("El archivo tiene comillas mal puestas.");
  const [header = [], ...body] = records;
  const names = header.map((name) => name.toLowerCase());
  if (!names.includes("codigo"))
    return unreadable('Falta la columna "codigo" en la primera fila.');
  if (new Set(names).size !== names.length)
    return unreadable("Hay columnas repetidas en la primera fila.");

  const rows = body
    .map((record, at) => ({ record, row: at + 2 }))
    .filter(({ record }) => record.some(Boolean))
    .map(({ record, row }) => ({
      row,
      code: record[names.indexOf("codigo")],
      result: readRow(names, record, officialName),
    }));
  const codes = rows.flatMap(({ code }) => (code ? [code] : []));
  const repeated = new Set(
    codes.filter((code, at) => codes.indexOf(code) !== at),
  );
  return {
    status: "read",
    listings: rows.flatMap(({ result }) =>
      "code" in result && !repeated.has(result.code) ? [result] : [],
    ),
    errors: rows.flatMap(({ row, result }) => {
      if ("message" in result) return [{ row, message: result.message }];
      return repeated.has(result.code)
        ? [{ row, message: "codigo: está repetido en el archivo." }]
        : [];
    }),
    ignoredColumns: header.filter(
      (name) => !(columns as readonly string[]).includes(name.toLowerCase()),
    ),
  };
}
