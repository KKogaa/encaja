// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { extractoProjectsSourceId } from "@/modules/shared-listings/schema";
import { fakeDb } from "../../../tests/fake-db";
import { getActiveExtractoProjects } from "./projects";

const client = vi.hoisted(() => ({
  create: vi.fn(),
  execute: vi.fn(),
}));

vi.mock("@libsql/client", async (original) => ({
  ...(await original<typeof import("@libsql/client")>()),
  createClient: client.create,
}));

const fake = fakeDb();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));

const row = {
  code: "projects.invalid:1",
  url: null,
  price_from_amount: 128000,
  price_from_currency: "USD",
  area_min_m2: 48,
  area_max_m2: 96,
  bedrooms_min: 1,
  bedrooms_max: 3,
  district: "Lince",
  stage: "planning",
  last_seen_at: "2026-10-01T10:00:00.000Z",
};

const sourceRecord = {
  id: extractoProjectsSourceId,
  name: "Proyectos inventados",
  evidence: "Invented permission",
  grantedOn: "2026-10-01",
  allowPhotos: false,
  allowPaidUse: false,
  allowAssistant: false,
};

function permit() {
  fake.insert("listingSource", sourceRecord);
}

beforeEach(() => {
  fake.reset();
  vi.stubEnv("EXTRACTO_DATABASE_URL", "libsql://extracto.invalid");
  vi.stubEnv("EXTRACTO_DATABASE_TOKEN", "invented");
  client.create.mockReturnValue({ execute: client.execute, close: () => {} });
  client.execute.mockResolvedValue({ rows: [row] });
});

afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("getActiveExtractoProjects", () => {
  it("reads nothing without a permission record", async () => {
    expect(await getActiveExtractoProjects()).toEqual({ status: "off" });
    expect(client.execute).not.toHaveBeenCalled();
  });

  it("reads the projects view and drops rows it can't use", async () => {
    permit();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    client.execute.mockResolvedValue({ rows: [row, { ...row, code: "" }] });
    const read = await getActiveExtractoProjects();
    expect(client.execute.mock.calls[0]?.[0]).toContain("encaja_projects_v1");
    expect(read).toMatchObject({
      status: "read",
      sourceName: "Proyectos inventados",
      projects: [{ code: "projects.invalid:1" }],
    });
  });

  it("says when the projects can't be read", async () => {
    permit();
    vi.spyOn(console, "error").mockImplementation(() => {});
    client.execute.mockRejectedValue(new Error("down"));
    expect(await getActiveExtractoProjects()).toEqual({
      status: "unavailable",
    });
  });
});
