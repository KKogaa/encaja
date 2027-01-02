// @vitest-environment node
import { LibsqlError } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "../../../tests/fake-db";
import { idOf } from "../../../tests/photos";
import { searchProjects } from "./project-search";

const fake = fakeDb();
const getDb = vi.hoisted(() => vi.fn());
vi.mock("@/server/db", () => ({ getDb }));

const client = vi.hoisted(() => ({
  create: vi.fn(),
  execute: vi.fn(),
  close: vi.fn(),
}));
vi.mock("@libsql/client", async (original) => ({
  ...(await original<typeof import("@libsql/client")>()),
  createClient: client.create,
}));

const host = "pictures.invented.example";
const url = `https://${host}/1.jpg`;
const code = "projects.invalid:7";
const project = {
  code,
  url: null,
  price_from_amount: 100_000,
  price_from_currency: "USD",
  area_min_m2: null,
  area_max_m2: null,
  bedrooms_min: null,
  bedrooms_max: null,
  district: "Lince",
  stage: null,
  last_seen_at: new Date().toISOString(),
};
const photo = {
  code,
  position: 1,
  url,
  source: "invented.example",
  copy_id: null,
};
const needs = {
  operation: "buy" as const,
  budget: {
    maxTotal: 150_000,
    currency: "USD" as const,
    priority: "must" as const,
  },
  districts: { slugs: ["lince"], priority: "must" as const },
};

function permit(allowPhotos: boolean) {
  fake.reset();
  fake.insert("listingSource", {
    id: "extracto-projects",
    name: "Proyectos inventados",
    allowPhotos,
  });
  fake.insert("district", { slug: "lince", name: "Lince" });
}

function views(photos: () => Promise<{ rows: object[] }>) {
  client.execute.mockImplementation(async (query) =>
    String(query.sql ?? query).includes("photos")
      ? photos()
      : { rows: [project] },
  );
}

async function found() {
  const selection = await searchProjects(needs);
  if (selection.status !== "read") throw new Error(selection.status);
  return selection.matches.map((match) => match.project.photos);
}

beforeEach(() => {
  vi.stubEnv("EXTRACTO_DATABASE_URL", "libsql://homes.invented.example");
  vi.stubEnv("EXTRACTO_DATABASE_TOKEN", "invented-token");
  vi.stubEnv("EXTRACTO_PHOTO_HOSTS", `${host}=Portal Inventado`);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  getDb.mockReturnValue(fake.db);
  client.create.mockReturnValue(client);
  permit(true);
  views(async () => ({ rows: [photo] }));
});

afterEach(() => vi.resetAllMocks());

describe("the photos of the projects found", () => {
  it("are encaja's own addresses, with the site's name", async () => {
    const segment = Buffer.from(code).toString("base64url");

    expect(await found()).toEqual([
      {
        first: `/fotos/p_${segment}/${idOf(url)}`,
        total: 1,
        site: "Portal Inventado",
      },
    ]);
  });

  it("aren't read without permission for photos", async () => {
    permit(false);

    expect(await found()).toEqual([undefined]);
    expect(client.execute).toHaveBeenCalledOnce();
  });

  it("are left out for a code that has no address", async () => {
    const long = "a".repeat(151);
    client.execute.mockImplementation(async (query) => ({
      rows: String(query.sql ?? query).includes("photos")
        ? [{ ...photo, code: long }]
        : [{ ...project, code: long }],
    }));

    expect(await found()).toEqual([undefined]);
  });

  it("are left out while their view doesn't exist", async () => {
    views(async () => {
      throw new LibsqlError("no such table", "SQLITE_UNKNOWN");
    });

    expect(await found()).toEqual([undefined]);
  });
});
