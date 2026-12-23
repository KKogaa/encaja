import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/server/db";
import { runSourcesCommand } from "./command";
import { getSharedListings } from "./data";

const sourceId = "test-agency";
let folder: string;

async function csv(...rows: string[]) {
  const path = join(folder, "shared.csv");
  await writeFile(
    path,
    ["codigo,alquiler,moneda,distrito", ...rows].join("\n"),
  );
  return path;
}

function record(...flags: string[]) {
  return runSourcesCommand([
    "record",
    sourceId,
    "--name",
    "Inmobiliaria de Prueba",
    "--evidence",
    "Correo de prueba",
    "--granted-on",
    "2026-12-01",
    ...flags,
  ]);
}

async function importRows(...rows: string[]) {
  return runSourcesCommand(["import", sourceId, await csv(...rows)]);
}

describe("sources command", () => {
  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), "sources-"));
  });
  afterEach(async () => {
    await getDb().sharedListing.deleteMany({ where: { sourceId } });
    await getDb().listingSource.deleteMany({ where: { id: sourceId } });
  });
  afterAll(async () => {
    await rm(folder, { recursive: true });
    await getDb().$disconnect();
  });

  it("imports nothing without a recorded permission", async () => {
    const outcome = await importRows("A,2500,PEN,Lince");

    expect(outcome.ok).toBe(false);
    expect(outcome.lines.join()).toContain("No hay un permiso registrado");
    expect(await getSharedListings(sourceId)).toEqual([]);
  });

  it("lists imported listings with their source and date, other uses off", async () => {
    await record();

    const outcome = await importRows("A,2500,PEN,jesus maria");

    expect(outcome.ok).toBe(true);
    expect(outcome.lines.at(-1)).toContain("Distrito: Jesús María");
    expect(outcome.lines.at(-1)).toMatch(
      /Inmobiliaria de Prueba, \d{1,2}\/\d{1,2}\/\d{4}$/,
    );
    expect(await getSharedListings(sourceId)).toMatchObject([
      {
        code: "A",
        importedAt: expect.any(Date),
        source: {
          name: "Inmobiliaria de Prueba",
          allows: { photos: false, paidUse: false, assistant: false },
        },
      },
    ]);
  });

  it("turns on only the uses the permission names", async () => {
    await record("--allow-photos");

    await importRows("A,2500,PEN,Lince");

    expect(await getSharedListings(sourceId)).toMatchObject([
      {
        source: { allows: { photos: true, paidUse: false, assistant: false } },
      },
    ]);
  });

  it("loads the valid rows and lists the invalid ones", async () => {
    await record();

    const outcome = await importRows("A,2500,PEN,Lince", "B,caro,PEN,Lince");

    expect(outcome.ok).toBe(false);
    expect(outcome.lines).toContainEqual(
      expect.stringMatching(/^Fila 3: alquiler/),
    );
    expect(await getSharedListings(sourceId)).toMatchObject([{ code: "A" }]);
  });

  it("updates a known code and keeps the listings a file leaves out", async () => {
    await record();
    await importRows("A,2500,PEN,Lince", "B,3000,PEN,Lince");

    await importRows("A,2700,PEN,Lince");

    expect(await getSharedListings(sourceId)).toMatchObject([
      { code: "A", facts: { rent: { amount: 2700 } } },
      { code: "B", facts: { rent: { amount: 3000 } } },
    ]);
  });

  it("does not replace a recorded permission", async () => {
    await record();

    const outcome = await record("--allow-photos");

    expect(outcome.ok).toBe(false);
    await importRows("A,2500,PEN,Lince");
    expect(await getSharedListings(sourceId)).toMatchObject([
      { source: { allows: { photos: false } } },
    ]);
  });
});
