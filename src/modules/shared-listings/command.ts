import "server-only";
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { factRows } from "@/modules/listings/fact-rows";
import {
  getActiveSharedListings,
  recordSource,
  setExpiry,
  setPhotos,
  withdrawSource,
} from "./data";
import { importFile } from "./import-file";
import {
  expiryDateSchema,
  sourceRecordSchema,
  type SharedListing,
} from "./schema";

export type Outcome = { ok: boolean; lines: string[] };

const usage = [
  "Uso:",
  "  pnpm sources record <id> --name <nombre> --evidence <dónde está el permiso> --granted-on <AAAA-MM-DD> [--expires-on <AAAA-MM-DD>] [--allow-photos] [--allow-paid-use] [--allow-assistant]",
  "  pnpm sources import <id> <archivo.csv>",
  "  pnpm sources expire <id> <AAAA-MM-DD, hoy o después>",
  "  pnpm sources photos <id> on|off",
  "  pnpm sources withdraw <id>",
];

function failed(...lines: string[]): Outcome {
  return { ok: false, lines };
}

function done(line: string): Outcome {
  return { ok: true, lines: [line] };
}

function noPermission(sourceId: string): string {
  return `No hay un permiso registrado para "${sourceId}".`;
}

function permissionEnded(sourceId: string): string {
  return `El permiso de "${sourceId}" fue retirado o venció.`;
}

async function record(args: string[]): Promise<Outcome> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      name: { type: "string" },
      evidence: { type: "string" },
      "granted-on": { type: "string" },
      "expires-on": { type: "string" },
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
    expiresOn: values["expires-on"],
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
  return done(`Permiso registrado: ${source.data.id}.`);
}

function describeListing({
  code,
  facts,
  url,
  source,
  importedAt,
}: SharedListing) {
  const date = importedAt?.toLocaleDateString("es-PE", {
    timeZone: "America/Lima",
  });
  const stated = factRows(facts).map(
    ({ label, value }) => `${label}: ${value}`,
  );
  const origin = [source.name, date].filter(Boolean).join(", ");
  return [code, ...stated, url ?? "sin enlace", origin].join(" · ");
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
  if (result.status === "read_from_turso")
    return failed(
      `Los avisos de "${sourceId}" se leen de Turso.`,
      "No se importó nada.",
    );
  if (result.status === "no_permission")
    return failed(noPermission(sourceId), "No se importó nada.");
  if (result.status === "permission_ended")
    return failed(permissionEnded(sourceId), "No se importó nada.");
  if (result.status === "unreadable")
    return failed(result.message, "No se importó nada.");

  const { listings, errors, ignoredColumns } = result;
  const shared = await getActiveSharedListings({ use: "free", sourceId });
  return {
    ok: errors.length === 0,
    lines: [
      `Importados: ${listings.length}. Filas con errores: ${errors.length}.`,
      ...errors.map(({ row, message }) => `Fila ${row}: ${message}`),
      ...(ignoredColumns.length
        ? [`Columnas ignoradas: ${ignoredColumns.join(", ")}.`]
        : []),
      "Avisos de esta fuente:",
      ...shared.listings.map(describeListing),
    ],
  };
}

async function expire(args: string[]): Promise<Outcome> {
  const [sourceId, day] = args;
  const date = expiryDateSchema.safeParse(day);
  if (!sourceId || !date.success) return failed(...usage);
  const result = await setExpiry(sourceId, date.data);
  if (result === "none") return failed(noPermission(sourceId));
  if (result === "ended") return failed(permissionEnded(sourceId));
  return done(`El permiso de "${sourceId}" vale hasta el ${date.data}.`);
}

const photoSwitch = new Map([
  ["on", { allowed: true, line: "Fotos activadas" }],
  ["off", { allowed: false, line: "Fotos desactivadas" }],
]);

async function photos(args: string[]): Promise<Outcome> {
  const [sourceId, position = ""] = args;
  const change = photoSwitch.get(position);
  if (!sourceId || !change) return failed(...usage);
  const result = await setPhotos(sourceId, change.allowed);
  if (result === "none") return failed(noPermission(sourceId));
  if (result === "ended") return failed(permissionEnded(sourceId));
  return done(`${change.line}: ${sourceId}.`);
}

async function withdraw(args: string[]): Promise<Outcome> {
  const [sourceId] = args;
  if (!sourceId) return failed(...usage);
  const result = await withdrawSource(sourceId);
  if (result === "none") return failed(noPermission(sourceId));
  if (result === "already_withdrawn")
    return done(`El permiso de "${sourceId}" ya estaba retirado.`);
  return done(`Permiso retirado: ${sourceId}. Sus avisos quedan ocultos.`);
}

const commands = new Map([
  ["record", record],
  ["import", load],
  ["expire", expire],
  ["photos", photos],
  ["withdraw", withdraw],
]);

export async function runSourcesCommand(args: string[]): Promise<Outcome> {
  const [name = "", ...rest] = args;
  const command = commands.get(name);
  return command ? command(rest) : failed(...usage);
}
