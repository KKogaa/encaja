import "server-only";
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { factRows } from "@/modules/listings/fact-rows";
import { getSharedListings, recordSource } from "./data";
import { importFile } from "./import-file";
import { sourceRecordSchema, type SharedListing } from "./schema";

export type Outcome = { ok: boolean; lines: string[] };

const usage = [
  "Uso:",
  "  pnpm sources record <id> --name <nombre> --evidence <dónde está el permiso> --granted-on <AAAA-MM-DD> [--allow-photos] [--allow-paid-use] [--allow-assistant]",
  "  pnpm sources import <id> <archivo.csv>",
];

function failed(...lines: string[]): Outcome {
  return { ok: false, lines };
}

async function record(args: string[]): Promise<Outcome> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      name: { type: "string" },
      evidence: { type: "string" },
      "granted-on": { type: "string" },
      "allow-photos": { type: "boolean" },
      "allow-paid-use": { type: "boolean" },
      "allow-assistant": { type: "boolean" },
    },
  });
  const source = sourceRecordSchema.safeParse({
    id: positionals[0],
    name: values.name,
    evidence: values.evidence,
    grantedOn: values["granted-on"],
    allowPhotos: values["allow-photos"],
    allowPaidUse: values["allow-paid-use"],
    allowAssistant: values["allow-assistant"],
  });
  if (!source.success) {
    const fields = source.error.issues.map((issue) => issue.path.join("."));
    return failed(`Datos inválidos: ${fields.join(", ")}.`, ...usage);
  }
  if ((await recordSource(source.data)) === "exists")
    return failed(`Ya hay un permiso registrado para "${source.data.id}".`);
  return { ok: true, lines: [`Permiso registrado: ${source.data.id}.`] };
}

function describeListing({
  code,
  facts,
  url,
  source,
  importedAt,
}: SharedListing) {
  const date = importedAt.toLocaleDateString("es-PE", {
    timeZone: "America/Lima",
  });
  const stated = factRows(facts).map(
    ({ label, value }) => `${label}: ${value}`,
  );
  return [code, ...stated, url ?? "sin enlace", `${source.name}, ${date}`].join(
    " · ",
  );
}

async function readText(path: string): Promise<string | undefined> {
  const bytes = await readFile(path);
  const text = bytes.toString("utf8");
  return text.includes("\uFFFD") ? undefined : text;
}

async function load(args: string[]): Promise<Outcome> {
  const [sourceId, path] = args;
  if (!sourceId || !path) return failed(...usage);
  const text = await readText(path);
  if (text === undefined) return failed("Guarda el archivo como CSV UTF-8.");
  const result = await importFile(sourceId, text);
  if (result.status === "no_permission")
    return failed(
      `No hay un permiso registrado para "${sourceId}". No se importó nada.`,
    );
  if (result.status === "unreadable")
    return failed(result.message, "No se importó nada.");

  const { listings, errors, ignoredColumns } = result;
  const shared = await getSharedListings(sourceId);
  return {
    ok: errors.length === 0,
    lines: [
      `Importados: ${listings.length}. Filas con errores: ${errors.length}.`,
      ...errors.map(({ row, message }) => `Fila ${row}: ${message}`),
      ...(ignoredColumns.length
        ? [`Columnas ignoradas: ${ignoredColumns.join(", ")}.`]
        : []),
      "Avisos de esta fuente:",
      ...shared.map(describeListing),
    ],
  };
}

const commands = new Map([
  ["record", record],
  ["import", load],
]);

export async function runSourcesCommand(args: string[]): Promise<Outcome> {
  const [name = "", ...rest] = args;
  const command = commands.get(name);
  return command ? command(rest) : failed(...usage);
}
