// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "../../../tests/fake-db";
import { runSourcesCommand } from "./command";

const fake = fakeDb();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("node:fs/promises", () => ({
  readFile: async () => Buffer.from("codigo,distrito\nA-1,lince\n"),
}));

function permit(id: string, permission: object = {}) {
  fake.insert("listingSource", {
    id,
    name: "Avisos de Prueba",
    allowPhotos: false,
    allowPaidUse: false,
    allowAssistant: false,
    ...permission,
  });
}

beforeEach(() => {
  fake.reset();
  fake.insert("district", { slug: "lince", name: "Lince" });
});

describe("pnpm sources photos", () => {
  it("turns the photos of a recorded source on and off, and nothing else", async () => {
    permit("extracto");
    permit("test-agency");
    const [before, other] = structuredClone(fake.rows("listingSource"));

    expect(await runSourcesCommand(["photos", "extracto", "on"])).toEqual({
      ok: true,
      lines: ["Fotos activadas: extracto."],
    });
    expect(fake.rows("listingSource")).toEqual([
      { ...before, allowPhotos: true },
      other,
    ]);

    expect(await runSourcesCommand(["photos", "extracto", "off"])).toEqual({
      ok: true,
      lines: ["Fotos desactivadas: extracto."],
    });
    expect(fake.rows("listingSource")).toEqual([before, other]);
  });

  it("refuses a source without a permission", async () => {
    expect(await runSourcesCommand(["photos", "extracto", "on"])).toEqual({
      ok: false,
      lines: ['No hay un permiso registrado para "extracto".'],
    });
  });

  it.each([
    { withdrawnAt: new Date("2026-12-01") },
    { expiresOn: new Date("2026-12-01") },
  ])("leaves a permission that ended as it was: %o", async (ended) => {
    permit("extracto", ended);

    expect(await runSourcesCommand(["photos", "extracto", "on"])).toEqual({
      ok: false,
      lines: ['El permiso de "extracto" fue retirado o venció.'],
    });
    expect(fake.rows("listingSource")).toMatchObject([{ allowPhotos: false }]);
  });

  it.each([[[]], [["extracto"]], [["extracto", "yes"]]])(
    "explains itself when it is given %o",
    async (args) => {
      permit("extracto");

      const { ok, lines } = await runSourcesCommand(["photos", ...args]);

      expect(ok).toBe(false);
      expect(lines).toContain("  pnpm sources photos <id> on|off");
      expect(fake.rows("listingSource")).toMatchObject([
        { allowPhotos: false },
      ]);
    },
  );
});

describe("pnpm sources import", () => {
  it.each(["extracto", "extracto-sales"])(
    "refuses %s, whose homes are read from Turso",
    async (id) => {
      permit(id);

      expect(await runSourcesCommand(["import", id, "homes.csv"])).toEqual({
        ok: false,
        lines: [
          `Los avisos de "${id}" se leen de Turso.`,
          "No se importó nada.",
        ],
      });
      expect(fake.rows("sharedListing")).toEqual([]);
    },
  );

  it("still loads and lists the homes of another source", async () => {
    permit("test-agency");

    const { ok, lines } = await runSourcesCommand([
      "import",
      "test-agency",
      "homes.csv",
    ]);

    expect(ok).toBe(true);
    expect(lines[0]).toBe("Importados: 1. Filas con errores: 0.");
    expect(lines.at(-1)).toMatch(/^A-1 · .*Lince.* · Avisos de Prueba, \d/);
  });
});
