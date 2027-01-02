// @vitest-environment node
import { LibsqlError } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readCurrentCodes } from "./codes";

const client = vi.hoisted(() => ({
  create: vi.fn(),
  execute: vi.fn(),
  close: vi.fn(),
}));
vi.mock("@libsql/client", async (original) => ({
  ...(await original<typeof import("@libsql/client")>()),
  createClient: client.create,
}));

const log = vi.fn();

beforeEach(() => {
  vi.stubEnv("EXTRACTO_DATABASE_URL", "libsql://homes.invented.example");
  vi.stubEnv("EXTRACTO_DATABASE_TOKEN", "invented-token");
  vi.spyOn(console, "error").mockImplementation(log);
  client.create.mockReturnValue(client);
});

afterEach(() => {
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/invented|old1|new1/);
  vi.resetAllMocks();
});

describe("reading the current codes of some homes", () => {
  it("asks the view once, with every code in one argument", async () => {
    client.execute.mockResolvedValue({
      rows: [{ code: "old1", current_code: "new1" }],
    });

    expect(await readCurrentCodes(["old1", "other"])).toEqual({
      status: "read",
      current: new Map([["old1", "new1"]]),
    });
    expect(client.execute).toHaveBeenCalledExactlyOnceWith({
      sql: "SELECT code, current_code FROM encaja_home_codes_v1 WHERE code IN (SELECT value FROM json_each(?))",
      args: ['["old1","other"]'],
    });
  });

  it("asks nothing for no codes or without extracto's settings", async () => {
    const none = { status: "read", current: new Map() };

    expect(await readCurrentCodes([])).toEqual(none);
    vi.stubEnv("EXTRACTO_DATABASE_URL", "");
    vi.stubEnv("EXTRACTO_DATABASE_TOKEN", "");
    expect(await readCurrentCodes(["old1"])).toEqual(none);

    expect(client.create).not.toHaveBeenCalled();
  });

  it.each(["encaja_home_codes_v1", "main.encaja_home_codes_v1"])(
    "reads no old codes while extracto has no view: %s",
    async (view) => {
      client.execute.mockRejectedValue(
        new LibsqlError(
          `SQLite error: no such table: ${view}`,
          "SQLITE_UNKNOWN",
        ),
      );

      expect(await readCurrentCodes(["old1"])).toEqual({
        status: "read",
        current: new Map(),
      });
      expect(log).not.toHaveBeenCalled();
    },
  );

  it.each([
    new LibsqlError("no such table: another_table", "SQLITE_UNKNOWN"),
    new LibsqlError("no such column: current_code", "SQLITE_UNKNOWN"),
    new LibsqlError("invented-token refused", "SERVER_ERROR"),
    new Error("no such table: encaja_home_codes_v1"),
  ])("is unavailable when the read fails: %o", async (error) => {
    client.execute.mockRejectedValue(error);

    expect(await readCurrentCodes(["old1"])).toEqual({ status: "unavailable" });
    expect(log).toHaveBeenCalledOnce();
  });

  it.each([{ current_code: null }, { current_code: "" }, { code: 1 }])(
    "is unavailable with a row it can't read: %o",
    async (bad) => {
      client.execute.mockResolvedValue({
        rows: [{ code: "old1", current_code: "new1", ...bad }],
      });

      expect(await readCurrentCodes(["old1"])).toEqual({
        status: "unavailable",
      });
    },
  );

  it("is unavailable with only one of the two settings", async () => {
    vi.stubEnv("EXTRACTO_DATABASE_TOKEN", "");

    expect(await readCurrentCodes(["old1"])).toEqual({ status: "unavailable" });
  });
});
