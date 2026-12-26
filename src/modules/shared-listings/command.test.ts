// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "../../../tests/fake-db";
import { runSourcesCommand } from "./command";

const fake = fakeDb();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("node:fs/promises", () => ({
  readFile: async () => Buffer.from("codigo,distrito\nA-1,lince\n"),
}));

function permit(id: string) {
  fake.insert("listingSource", {
    id,
    name: "Avisos de Prueba",
    allowPhotos: false,
    allowPaidUse: false,
    allowAssistant: false,
  });
}

beforeEach(() => {
  fake.reset();
  fake.insert("district", { slug: "lince", name: "Lince" });
});

describe("pnpm sources import", () => {
  it("refuses extracto, whose homes are read from Turso", async () => {
    permit("extracto");

    expect(
      await runSourcesCommand(["import", "extracto", "homes.csv"]),
    ).toEqual({
      ok: false,
      lines: [
        'Los avisos de "extracto" se leen de Turso.',
        "No se importó nada.",
      ],
    });
    expect(fake.rows("sharedListing")).toEqual([]);
  });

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
