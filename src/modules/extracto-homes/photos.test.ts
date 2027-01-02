// @vitest-environment node
import { LibsqlError } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { idOf } from "../../../tests/photos";
import { readHomePhotos, readProjectPhotos } from "./photos";

const client = vi.hoisted(() => ({
  create: vi.fn(),
  execute: vi.fn(),
  close: vi.fn(),
}));
vi.mock("@libsql/client", async (original) => ({
  ...(await original<typeof import("@libsql/client")>()),
  createClient: client.create,
}));

const hosts = ["pictures.invented.example"];
const url = "https://pictures.invented.example/1.jpg";
const copyId = "0123456789abcdef".repeat(2);
const row = {
  code: "home1",
  position: 1,
  url,
  source: "invented.example",
  copy_id: copyId,
};
const log = { warn: vi.fn(), error: vi.fn() };

beforeEach(() => {
  vi.stubEnv("EXTRACTO_DATABASE_URL", "libsql://homes.invented.example");
  vi.stubEnv("EXTRACTO_DATABASE_TOKEN", "invented-token");
  vi.spyOn(console, "warn").mockImplementation(log.warn);
  vi.spyOn(console, "error").mockImplementation(log.error);
  client.create.mockReturnValue(client);
});

afterEach(() => {
  expect(
    JSON.stringify([log.warn.mock.calls, log.error.mock.calls]),
  ).not.toMatch(/invented|home1|0123456789abcdef/);
  vi.resetAllMocks();
  vi.useRealTimers();
});

describe("reading the photos of some homes", () => {
  it("asks the view once, by column name and only for those homes", async () => {
    client.execute.mockResolvedValue({ rows: [row] });

    expect(await readHomePhotos(["home1", "home2"], hosts)).toEqual({
      status: "read",
      photos: [{ ...row, id: idOf(url) }],
    });
    expect(client.execute).toHaveBeenCalledExactlyOnceWith({
      sql: "SELECT code, position, url, source, copy_id FROM encaja_home_photos_v1 WHERE code IN (?, ?) ORDER BY code, position",
      args: ["home1", "home2"],
    });
    expect(client.close).toHaveBeenCalled();
  });

  it("reads them as before while the view has no copies", async () => {
    client.execute
      .mockRejectedValueOnce(
        new LibsqlError(
          "SQLite error: no such column: copy_id",
          "SQLITE_UNKNOWN",
        ),
      )
      .mockResolvedValueOnce({ rows: [{ ...row, copy_id: null }] });

    expect(await readHomePhotos(["home1"], hosts)).toEqual({
      status: "read",
      photos: [{ ...row, copy_id: null, id: idOf(url) }],
    });
    expect(client.execute).toHaveBeenLastCalledWith({
      sql: "SELECT code, position, url, source, NULL AS copy_id FROM encaja_home_photos_v1 WHERE code IN (?) ORDER BY code, position",
      args: ["home1"],
    });
    expect(client.execute).toHaveBeenCalledTimes(2);
  });

  it("doesn't try again when another column is missing", async () => {
    client.execute.mockRejectedValue(
      new LibsqlError("no such column: position", "SQLITE_UNKNOWN"),
    );

    expect(await readHomePhotos(["home1"], hosts)).toEqual({
      status: "unavailable",
    });
    expect(client.execute).toHaveBeenCalledOnce();
  });

  it("asks nothing for no homes", async () => {
    expect(await readHomePhotos([], hosts)).toEqual({
      status: "read",
      photos: [],
    });
    expect(client.create).not.toHaveBeenCalled();
  });

  it.each([
    { code: null },
    { position: 0 },
    { url: null },
    { source: "" },
    { url: "https://elsewhere.example/1.jpg" },
    { copy_id: "../other-file" },
    { copy_id: copyId.toUpperCase() },
  ])("leaves out only the photo with %o", async (bad) => {
    client.execute.mockResolvedValue({ rows: [{ ...row, ...bad }, row] });

    expect(await readHomePhotos(["home1"], hosts)).toMatchObject({
      photos: [row],
    });
    expect(log.warn).toHaveBeenCalledWith("Extracto photos left out: 1");
  });
});

describe("when the photos can't be read", () => {
  it("is off without extracto's settings", async () => {
    vi.stubEnv("EXTRACTO_DATABASE_URL", "");
    vi.stubEnv("EXTRACTO_DATABASE_TOKEN", "");

    expect(await readHomePhotos(["home1"], hosts)).toEqual({ status: "off" });
    expect(client.create).not.toHaveBeenCalled();
  });

  it("never throws, also with only one of the settings", async () => {
    vi.stubEnv("EXTRACTO_DATABASE_TOKEN", "");

    expect(await readHomePhotos(["home1"], hosts)).toEqual({
      status: "unavailable",
    });
  });

  it("logs only the kind of error when the view doesn't exist", async () => {
    client.execute.mockRejectedValue(
      new LibsqlError("no such table: invented", "SQLITE_UNKNOWN"),
    );

    expect(await readHomePhotos(["home1"], hosts)).toEqual({
      status: "unavailable",
    });
    expect(log.error).toHaveBeenCalledExactlyOnceWith(
      "Extracto photos unavailable: SQLITE_UNKNOWN",
    );
  });

  it("waits 1 second at most", async () => {
    vi.useFakeTimers();
    client.execute.mockReturnValue(new Promise(() => {}));
    let result: unknown;
    void readHomePhotos(["home1"], hosts).then((read) => (result = read));

    await vi.advanceTimersByTimeAsync(999);
    expect(result).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);

    expect(result).toEqual({ status: "unavailable" });
  });
});

describe("reading the photos of some projects", () => {
  it("asks their own view, for those codes", async () => {
    const photo = { ...row, code: "site.invented.example:7" };
    client.execute.mockResolvedValue({ rows: [photo] });

    expect(await readProjectPhotos([photo.code], hosts)).toEqual({
      status: "read",
      photos: [{ ...photo, id: idOf(url) }],
    });
    expect(client.execute).toHaveBeenCalledExactlyOnceWith({
      sql: "SELECT code, position, url, source, copy_id FROM encaja_project_photos_v1 WHERE code IN (?) ORDER BY code, position",
      args: [photo.code],
    });
  });

  it("has none while the view doesn't exist", async () => {
    client.execute.mockRejectedValue(
      new LibsqlError("no such table", "SQLITE_UNKNOWN"),
    );

    expect(await readProjectPhotos(["a:1"], hosts)).toEqual({
      status: "unavailable",
    });
  });
});
