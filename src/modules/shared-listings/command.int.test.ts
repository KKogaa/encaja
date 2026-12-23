import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { getDb } from "@/server/db";
import { runSourcesCommand } from "./command";
import { getActiveSharedListings } from "./data";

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
    vi.useRealTimers();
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
    expect(await getActiveSharedListings(sourceId)).toEqual([]);
  });

  it("lists imported listings with their source and date, other uses off", async () => {
    await record();

    const outcome = await importRows("A,2500,PEN,jesus maria");

    expect(outcome.ok).toBe(true);
    expect(outcome.lines.at(-1)).toContain("Distrito: Jesús María");
    expect(outcome.lines.at(-1)).toMatch(
      /Inmobiliaria de Prueba, \d{1,2}\/\d{1,2}\/\d{4}$/,
    );
    expect(await getActiveSharedListings(sourceId)).toMatchObject([
      {
        sourceId,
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

    expect(await getActiveSharedListings(sourceId)).toMatchObject([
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
    expect(await getActiveSharedListings(sourceId)).toMatchObject([
      { code: "A" },
    ]);
  });

  it("updates a known code and keeps the listings a file leaves out", async () => {
    await record();
    await importRows("A,2500,PEN,Lince", "B,3000,PEN,Lince");

    await importRows("A,2700,PEN,Lince");

    expect(await getActiveSharedListings(sourceId)).toMatchObject([
      { code: "A", facts: { rent: { amount: 2700 } } },
      { code: "B", facts: { rent: { amount: 3000 } } },
    ]);
  });

  it("does not replace a recorded permission", async () => {
    await record();

    const outcome = await record("--allow-photos");

    expect(outcome.ok).toBe(false);
    await importRows("A,2500,PEN,Lince");
    expect(await getActiveSharedListings(sourceId)).toMatchObject([
      { source: { allows: { photos: false } } },
    ]);
  });

  async function recordAndImport(...flags: string[]) {
    await record(...flags);
    await importRows("A,2500,PEN,Lince", "B,3000,PEN,Lince");
  }

  function setClock(time: string) {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(time) });
  }

  const untouched = [
    { code: "A", facts: { rent: { amount: 2500 } } },
    { code: "B", facts: { rent: { amount: 3000 } } },
  ];

  it("hides a withdrawn source's listings, keeps them, and can repeat", async () => {
    await recordAndImport();

    const first = await runSourcesCommand(["withdraw", sourceId]);
    const second = await runSourcesCommand(["withdraw", sourceId]);

    expect([first.ok, second.ok]).toEqual([true, true]);
    expect(second.lines.join()).toContain("ya estaba retirado");
    expect(await getActiveSharedListings(sourceId)).toEqual([]);
    expect(await getActiveSharedListings()).not.toContainEqual(
      expect.objectContaining({
        source: expect.objectContaining({ name: "Inmobiliaria de Prueba" }),
      }),
    );
    expect(await getDb().sharedListing.count({ where: { sourceId } })).toBe(2);
  });

  it("shows a permission through its last day in Lima and not after", async () => {
    setClock("2027-01-10T12:00:00-05:00");
    await recordAndImport("--expires-on", "2027-01-31");

    setClock("2027-01-31T23:59:00-05:00");
    expect(await getActiveSharedListings(sourceId)).toMatchObject(untouched);

    setClock("2027-02-01T00:00:00-05:00");
    expect(await getActiveSharedListings(sourceId)).toEqual([]);
  });

  it("sets an expiry date on a recorded permission", async () => {
    setClock("2027-01-10T12:00:00-05:00");
    await recordAndImport();

    const outcome = await runSourcesCommand(["expire", sourceId, "2027-01-10"]);

    expect(outcome.ok).toBe(true);
    setClock("2027-01-11T08:00:00-05:00");
    expect(await getActiveSharedListings(sourceId)).toEqual([]);
  });

  it("rejects an expiry date that has passed", async () => {
    setClock("2027-01-10T12:00:00-05:00");
    const recorded = await record("--expires-on", "2027-01-09");
    await record();

    const expired = await runSourcesCommand(["expire", sourceId, "2027-01-09"]);

    expect([recorded.ok, expired.ok]).toEqual([false, false]);
  });

  it.each([
    ["withdrawn", ["withdraw", sourceId]],
    ["expired", ["expire", sourceId, "2027-01-10"]],
  ])("does not import or renew a %s permission", async (_, end) => {
    setClock("2027-01-10T12:00:00-05:00");
    await recordAndImport();
    await runSourcesCommand(end);
    setClock("2027-01-11T12:00:00-05:00");

    const imported = await importRows("A,2700,PEN,Lince");
    const renewed = await runSourcesCommand(["expire", sourceId, "2027-12-31"]);

    expect([imported.ok, renewed.ok]).toEqual([false, false]);
    expect(imported.lines).toContain("No se importó nada.");
    expect(await getActiveSharedListings(sourceId)).toEqual([]);
    expect(
      await getDb().sharedListing.findFirst({
        where: { sourceId, code: "A" },
      }),
    ).toMatchObject({ facts: { rent: { amount: 2500 } } });
  });

  it.each(["withdraw", "expire"])(
    "%s fails for a source with no permission",
    async (command) => {
      const outcome = await runSourcesCommand([
        command,
        sourceId,
        "2999-01-01",
      ]);

      expect(outcome.ok).toBe(false);
      expect(outcome.lines.join()).toContain("No hay un permiso registrado");
    },
  );

  it("keeps listings active when the file cannot be read", async () => {
    await recordAndImport();

    const malformed = await importRows('"A,2700,PEN,Lince');
    await expect(
      runSourcesCommand(["import", sourceId, join(folder, "missing.csv")]),
    ).rejects.toThrow();

    expect(malformed.ok).toBe(false);
    expect(await getActiveSharedListings(sourceId)).toMatchObject(untouched);
  });

  it("keeps listings active when some rows are invalid or cut off", async () => {
    await recordAndImport();

    const outcome = await importRows("A,caro,PEN,Lince", "B,30");

    expect(outcome.ok).toBe(false);
    expect(await getActiveSharedListings(sourceId)).toMatchObject(untouched);
  });

  it("changes nothing when saving fails", async () => {
    await recordAndImport();
    const rejectedByPostgres = "C\u0000";

    await expect(
      importRows("A,2700,PEN,Lince", `${rejectedByPostgres},900,PEN,Lince`),
    ).rejects.toThrow();

    expect(await getActiveSharedListings(sourceId)).toMatchObject(untouched);
  });
});
