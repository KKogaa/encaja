import { LibsqlError } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import { positionRules } from "./config";
import { readExtractoHomes, readExtractoRooms } from "./data";

const client = vi.hoisted(() => ({
  create: vi.fn(),
  execute: vi.fn(),
  close: vi.fn(),
}));

vi.mock("@libsql/client", async (original) => ({
  ...(await original<typeof import("@libsql/client")>()),
  createClient: client.create,
}));

const address = "libsql://invented-homes.example";
const token = "invented-token";

const row = {
  code: "home-1",
  url: "https://portal.example/aviso/1",
  rent_amount: 2500,
  rent_currency: "PEN",
  maintenance_included: 0,
  maintenance_amount: 200,
  maintenance_currency: "PEN",
  area_m2: 65.5,
  bedrooms: 2,
  district: "Lince",
  balcony: 1,
  parking: 0,
  pets_allowed: 1,
  furnished: 0,
  fridge: 1,
  washing_machine: 0,
  last_seen_at: "2026-12-24T10:30:00.000Z",
  address: null,
  latitude: null,
  longitude: null,
  location_approximate: null,
};

const emptyRow = {
  ...Object.fromEntries(Object.keys(row).map((column) => [column, null])),
  code: "home-2",
  last_seen_at: row.last_seen_at,
};

const roomRow = {
  ...row,
  code: "room-1",
  rental_unit: "private_room",
  area_m2: 14,
  bathroom_type: "shared",
  bills_included: "some",
  minimum_stay_months: 6,
  max_occupants: 1,
  current_housemates: 0,
  tenant_preference: "solo mujeres",
};

const log = { warn: vi.fn(), error: vi.fn() };

function answers(...rows: unknown[]) {
  client.execute.mockResolvedValue({ rows });
}

async function readHomes() {
  const result = await readExtractoHomes();
  if (result.status !== "read") throw new Error(result.status);
  return result.homes;
}

async function roomsRead() {
  const result = await readExtractoRooms();
  if (result.status !== "read") throw new Error(result.status);
  return result.homes;
}

function logged() {
  return JSON.stringify([log.warn.mock.calls, log.error.mock.calls]);
}

beforeEach(() => {
  vi.stubEnv("EXTRACTO_DATABASE_URL", address);
  vi.stubEnv("EXTRACTO_DATABASE_TOKEN", token);
  client.create.mockReturnValue({
    execute: client.execute,
    close: client.close,
  });
  vi.spyOn(console, "warn").mockImplementation(log.warn);
  vi.spyOn(console, "error").mockImplementation(log.error);
});

afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("reading extracto's homes", () => {
  it("returns each home with its code, facts, link and date last seen", async () => {
    answers(row);

    expect(await readHomes()).toEqual([
      {
        code: "home-1",
        url: "https://portal.example/aviso/1",
        lastSeenAt: new Date("2026-12-24T10:30:00.000Z"),
        facts: {
          ...nothingStated,
          homeKind: "whole_home",
          rent: { amount: 2500, currency: "PEN" },
          maintenance: { amount: 200, currency: "PEN" },
          areaM2: 65.5,
          bedrooms: 2,
          district: "Lince",
          balcony: true,
          parking: false,
          petsAllowed: true,
          furnished: false,
          fridge: true,
          washingMachine: false,
        },
      },
    ]);
    expect(client.create).toHaveBeenCalledWith({
      url: address,
      authToken: token,
    });
    expect(client.close).toHaveBeenCalled();
  });

  it.each([
    ["homes", readHomes, row],
    ["rooms", roomsRead, roomRow],
  ])("reads the address of %s as written", async (_view, read, stored) => {
    answers({ ...stored, address: "  Av. Inventada 123, Lince " });

    expect((await read())[0]?.address).toBe("Av. Inventada 123, Lince");
  });

  it.each(["x".repeat(201), "   ", "Lince, Lima, Perú", "Distrito de Lince"])(
    "keeps a home without the address %o",
    async (stated) => {
      answers({ ...row, address: stated });

      const homes = await readHomes();

      expect(homes.map(({ code }) => code)).toEqual(["home-1"]);
      expect(homes[0]).not.toHaveProperty("address");
      expect(logged()).not.toContain(stated.trim() || "Lince");
    },
  );

  it("treats a district whose name holds the city as only the district", async () => {
    answers({
      ...row,
      district: "Cercado de Lima",
      address: "Cercado de Lima",
    });

    expect((await readHomes())[0]).not.toHaveProperty("address");
  });

  it("asks only the view, by column name", async () => {
    answers();

    await readHomes();

    const [query] = client.execute.mock.calls[0] ?? [];
    expect(query).toMatch(
      /^SELECT code, url, [a-z0-9_, ]+ FROM encaja_homes_v1$/,
    );
    expect(query).toMatch(/\bfridge\b/);
    expect(query).toMatch(/\bwashing_machine\b/);
  });

  it("reads again on every call", async () => {
    answers(row);
    await readHomes();
    answers();

    expect(await readHomes()).toEqual([]);
  });

  it("leaves every empty fact unknown", async () => {
    answers(emptyRow);

    const [home] = await readHomes();

    expect(home?.url).toBeNull();
    expect(home?.facts).toEqual({ ...nothingStated, homeKind: "whole_home" });
  });

  it("leaves a district of only spaces unknown", async () => {
    answers({ ...row, district: "  " });

    const [home] = await readHomes();

    expect(home?.facts.district).toBeNull();
  });

  it("reads maintenance that the rent includes", async () => {
    answers({ ...row, maintenance_included: 1, maintenance_amount: null });

    const [home] = await readHomes();

    expect(home?.facts.maintenance).toBe("included");
  });

  it.each([
    { rent_currency: "EUR" },
    { maintenance_currency: "EUR" },
    { area_m2: -1 },
    { rent_amount: 0 },
    { bedrooms: 1.5 },
    { balcony: 2 },
    { fridge: 2 },
    { washing_machine: 2 },
    { code: null },
    { code: " " },
    { district: "x".repeat(61) },
    { last_seen_at: "yesterday" },
  ])("leaves out only the row with %o", async (bad) => {
    answers(row, { ...row, code: "home-2", district: "Breña", ...bad });

    expect((await readHomes()).map(({ code }) => code)).toEqual(["home-1"]);
    expect(log.warn).toHaveBeenCalledWith("Extracto homes left out: 1");
    expect(logged()).not.toMatch(/home-|Breña|portal/);
  });

  it.each([
    "ftp://portal.example/aviso/1",
    "javascript:alert(1)",
    "portal.example/aviso/1",
    "https://someone@portal.example/aviso/1",
    "https://portal.example/aviso?phone=999",
    "https://wa.me/51999999999",
    "https://portal.example/a viso",
  ])("keeps the home without the link %s", async (url) => {
    answers({ ...row, url });

    expect(await readHomes()).toMatchObject([{ code: "home-1", url: null }]);
  });
});

describe("reading extracto's rooms", () => {
  async function readRooms() {
    const result = await readExtractoRooms();
    if (result.status !== "read") throw new Error(result.status);
    return result.homes;
  }

  it("returns what the listing states about the room, without bedrooms", async () => {
    answers(roomRow);

    expect(await readRooms()).toEqual([
      {
        code: "room-1",
        url: "https://portal.example/aviso/1",
        lastSeenAt: new Date("2026-12-24T10:30:00.000Z"),
        facts: {
          rent: { amount: 2500, currency: "PEN" },
          maintenance: { amount: 200, currency: "PEN" },
          areaM2: 14,
          bedrooms: null,
          district: "Lince",
          balcony: true,
          parking: false,
          petsAllowed: true,
          furnished: false,
          fridge: true,
          washingMachine: false,
          homeKind: "private_room",
          bathroom: "shared",
          billsIncluded: "some",
          minimumStayMonths: 6,
          maxOccupants: 1,
          currentHousemates: 0,
          tenantPreference: "solo mujeres",
        },
      },
    ]);
  });

  it("asks only the rooms view, by column name", async () => {
    answers();

    await readRooms();

    const [query] = client.execute.mock.calls[0] ?? [];
    expect(query).toMatch(
      /^SELECT code, url, [a-z0-9_, ]+ FROM encaja_rooms_v1$/,
    );
    expect(query).not.toMatch(/bedrooms/);
    expect(query).toMatch(/\bfridge\b/);
    expect(query).toMatch(/\bwashing_machine\b/);
  });

  it("leaves every empty fact unknown, and the kind of an unclear one", async () => {
    answers({
      ...Object.fromEntries(
        Object.keys(roomRow).map((column) => [column, null]),
      ),
      code: "room-2",
      rental_unit: "unknown",
      last_seen_at: row.last_seen_at,
    });

    const [room] = await readRooms();

    expect(room?.facts).toEqual({
      ...nothingStated,
      homeKind: "shared_unclear",
    });
  });

  it.each([
    { rental_unit: "whole_home" },
    { rental_unit: null },
    { bathroom_type: "ensuite" },
    { bills_included: 1 },
    { max_occupants: 0 },
    { tenant_preference: "an invented text" },
  ])("leaves out only the row with %o", async (bad) => {
    answers(roomRow, { ...roomRow, code: "room-2", ...bad });

    expect((await readRooms()).map(({ code }) => code)).toEqual(["room-1"]);
    expect(log.warn).toHaveBeenCalledWith("Extracto rooms left out: 1");
    expect(logged()).not.toMatch(/room-|invented/);
  });

  it("says unavailable when the view is missing", async () => {
    client.execute.mockRejectedValue(
      new LibsqlError("no such table", "SQLITE_UNKNOWN"),
    );

    expect(await readExtractoRooms()).toEqual({ status: "unavailable" });
    expect(log.error).toHaveBeenCalledWith(
      "Extracto rooms unavailable: SQLITE_UNKNOWN",
    );
  });

  it.each([
    [
      "homes",
      readExtractoHomes,
      row,
      "encaja_homes_v1",
      "no such column: fridge",
      "whole_home",
    ],
    [
      "homes",
      readExtractoHomes,
      row,
      "encaja_homes_v1",
      "SQLITE_ERROR: no such column: encaja_homes_v1.washing_machine",
      "whole_home",
    ],
    [
      "rooms",
      readExtractoRooms,
      roomRow,
      "encaja_rooms_v1",
      'no such column: "washing_machine"',
      "private_room",
    ],
  ] as const)(
    "retries %s once without equipment columns on %s",
    async (view, reader, fullRow, table, message, homeKind) => {
      const withoutEquipment = Object.fromEntries(
        Object.entries(fullRow).filter(
          ([column]) => column !== "fridge" && column !== "washing_machine",
        ),
      );
      client.execute
        .mockRejectedValueOnce(new LibsqlError(message, "SQLITE_UNKNOWN"))
        .mockResolvedValueOnce({ rows: [withoutEquipment] });

      const result = await reader();

      expect(result).toMatchObject({
        status: "read",
        homes: [
          {
            code: fullRow.code,
            facts: {
              homeKind,
              fridge: null,
              washingMachine: null,
              furnished: false,
            },
          },
        ],
      });
      expect(client.execute).toHaveBeenCalledTimes(2);
      const [retryQuery] = client.execute.mock.calls[1] ?? [];
      expect(retryQuery).toMatch(
        new RegExp(`^SELECT code, url, [a-z0-9_, ]+ FROM ${table}$`),
      );
      expect(retryQuery).not.toMatch(/fridge|washing_machine/);
      expect(log.warn).toHaveBeenCalledWith(
        `Extracto ${view} missing columns: fridge, washing_machine`,
      );
      expect(logged()).not.toMatch(/invented|home-1|room-1|portal/);
      expect(client.close).toHaveBeenCalledTimes(1);
    },
  );
});

describe("when extracto can't be read", () => {
  it.each(["no such column: balcony", "no such column: fridge_notes"])(
    "does not retry when another column is missing (%s)",
    async (message) => {
      client.execute.mockRejectedValue(
        new LibsqlError(message, "SQLITE_UNKNOWN"),
      );

      expect(await readExtractoHomes()).toEqual({ status: "unavailable" });
      expect(client.execute).toHaveBeenCalledTimes(1);
      expect(log.warn).not.toHaveBeenCalled();
      expect(client.close).toHaveBeenCalledTimes(1);
    },
  );

  it("retries only once when the retry also fails", async () => {
    client.execute
      .mockRejectedValueOnce(
        new LibsqlError("no such column: fridge", "SQLITE_UNKNOWN"),
      )
      .mockRejectedValueOnce(
        new LibsqlError("no such column: washing_machine", "SQLITE_UNKNOWN"),
      );

    expect(await readExtractoHomes()).toEqual({ status: "unavailable" });
    expect(client.execute).toHaveBeenCalledTimes(2);
    expect(log.error).toHaveBeenCalledWith(
      "Extracto homes unavailable: SQLITE_UNKNOWN",
    );
    expect(client.close).toHaveBeenCalledTimes(1);
  });

  it("shares the 5-second limit across the retry", async () => {
    vi.useFakeTimers();
    client.execute
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) =>
            setTimeout(
              () =>
                reject(
                  new LibsqlError("no such column: fridge", "SQLITE_UNKNOWN"),
                ),
              3_000,
            ),
          ),
      )
      .mockImplementationOnce(() => new Promise(() => {}));
    let result: unknown;
    void readExtractoHomes().then((read) => (result = read));

    await vi.advanceTimersByTimeAsync(3_000);
    expect(client.execute).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1_999);
    expect(result).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);

    expect(result).toEqual({ status: "unavailable" });
    expect(log.error).toHaveBeenCalledWith(
      "Extracto homes unavailable: TimeoutError",
    );
    expect(client.close).toHaveBeenCalledTimes(1);
  });
  it.each([
    ["refuses the token", new LibsqlError(`401 ${address}`, "SERVER_ERROR")],
    ["has no view", new LibsqlError("no such table", "SQLITE_UNKNOWN")],
    ["can't be reached", new TypeError(`fetch failed: ${address} ${token}`)],
  ])("says unavailable when the database %s", async (_, error) => {
    client.execute.mockRejectedValue(error);

    expect(await readExtractoHomes()).toEqual({ status: "unavailable" });
    expect(log.error).toHaveBeenCalledOnce();
    expect(logged()).not.toMatch(/invented/);
    expect(client.close).toHaveBeenCalled();
  });

  it("says unavailable after 5 seconds without an answer", async () => {
    vi.useFakeTimers();
    client.execute.mockReturnValue(new Promise(() => {}));
    let result: unknown;
    void readExtractoHomes().then((read) => (result = read));

    await vi.advanceTimersByTimeAsync(4_999);
    expect(result).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);

    expect(result).toEqual({ status: "unavailable" });
    expect(log.error).toHaveBeenCalledWith(
      "Extracto homes unavailable: TimeoutError",
    );
  });
});

describe("reading extracto's homes by code", () => {
  it("asks only for the requested codes and returns nothing when empty", async () => {
    expect(await readExtractoHomes([])).toEqual({
      status: "read",
      homes: [],
      invalidCodes: [],
    });
    expect(client.execute).not.toHaveBeenCalled();

    answers(row);
    const result = await readExtractoHomes(["home-1", "missing-1"]);

    expect(result.status).toBe("read");
    const [statement] = client.execute.mock.calls[0] ?? [];
    expect(statement).toEqual({
      sql: expect.stringMatching(
        /^SELECT code, url, [a-z0-9_, ]+ FROM encaja_homes_v1 WHERE code IN \(SELECT value FROM json_each\(\?\)\)$/,
      ),
      args: [JSON.stringify(["home-1", "missing-1"])],
    });
  });

  it("reports invalid rows by code without logging them", async () => {
    answers(row, { ...row, code: "bad-1", rent_currency: "EUR" });

    const result = await readExtractoHomes(["home-1", "bad-1"]);

    expect(result).toMatchObject({
      status: "read",
      homes: [{ code: "home-1" }],
      invalidCodes: ["bad-1"],
    });
    expect(logged()).not.toContain("bad-1");
  });
});

describe("settings", () => {
  it("is not connected without both, and makes no call", async () => {
    vi.stubEnv("EXTRACTO_DATABASE_URL", "");
    vi.stubEnv("EXTRACTO_DATABASE_TOKEN", "");

    expect(await readExtractoHomes()).toEqual({ status: "not-connected" });
    expect(client.create).not.toHaveBeenCalled();
  });

  it.each(["EXTRACTO_DATABASE_URL", "EXTRACTO_DATABASE_TOKEN"])(
    "names %s when it is the only one missing",
    async (name) => {
      vi.stubEnv(name, "");

      await expect(readExtractoHomes()).rejects.toThrow(`${name} is not set`);
      expect(client.create).not.toHaveBeenCalled();
    },
  );
});

const pair = { latitude: -12.1, longitude: -77.03 };

function noColumn(column: string) {
  return new LibsqlError(`no such column: ${column}`, "SQLITE_ERROR");
}

function statements(): string[] {
  return client.execute.mock.calls.map(([query]) => query);
}

describe("the position of extracto's homes", () => {
  it.each([
    ["homes", readHomes, row],
    ["rooms", roomsRead, roomRow],
  ])("reads the pair of %s", async (_view, read, stored) => {
    answers({ ...stored, ...pair, location_approximate: 0 });

    expect((await read())[0]?.coordinates).toEqual({
      ...pair,
      approximate: false,
    });
    expect(statements()[0]).toContain(
      "latitude, longitude, location_approximate",
    );
  });

  it.each([
    [1, true],
    [null, false],
  ])("reads the mark %s as approximate: %s", async (mark, approximate) => {
    answers({ ...row, ...pair, location_approximate: mark });

    expect((await readHomes())[0]?.coordinates?.approximate).toBe(approximate);
  });

  it.each([
    ["half a pair", { latitude: -12.1 }],
    ["text", { latitude: "-12.1", longitude: "-77.03" }],
    ["0/0", { latitude: 0, longitude: 0 }],
    ["a point outside Peru", { latitude: 40.4, longitude: -3.7 }],
    ["swapped values", { latitude: -77.03, longitude: -12.1 }],
  ])("drops %s and keeps the home", async (_case, position) => {
    answers({ ...row, ...position });

    const homes = await readHomes();

    expect(homes).toHaveLength(1);
    expect(homes[0]).not.toHaveProperty("coordinates");
  });

  it("fails one read only while the view lacks the columns", async () => {
    vi.stubEnv("EXTRACTO_DATABASE_URL", "libsql://old-views.example");
    vi.useFakeTimers({ toFake: ["Date"] });
    client.execute.mockRejectedValueOnce(noColumn("latitude"));
    answers(row);

    expect(await readHomes()).toHaveLength(1);
    expect(await readHomes()).toHaveLength(1);

    expect(statements()).toHaveLength(3);
    expect(statements()[1]).not.toContain("latitude");
    expect(statements()[2]).toBe(statements()[1]);
    expect(log.warn).toHaveBeenCalledTimes(1);
  });

  it("asks for the columns again later", async () => {
    vi.stubEnv("EXTRACTO_DATABASE_URL", "libsql://updated-views.example");
    vi.useFakeTimers({ toFake: ["Date"] });
    client.execute.mockRejectedValueOnce(noColumn("latitude"));
    answers({ ...row, ...pair });
    await readHomes();

    vi.advanceTimersByTime(positionRules.recheckColumnsMs);
    const [home] = await readHomes();

    expect(home?.coordinates).toMatchObject(pair);
  });

  it("reads a view that lacks the equipment and the position", async () => {
    vi.stubEnv("EXTRACTO_DATABASE_URL", "libsql://oldest-views.example");
    client.execute
      .mockRejectedValueOnce(noColumn("fridge"))
      .mockRejectedValueOnce(noColumn("latitude"));
    answers({ ...row, fridge: undefined, washing_machine: undefined });

    const [home] = await readHomes();

    expect(home?.facts).toMatchObject({ fridge: null, washingMachine: null });
    expect(statements()[2]).not.toMatch(/fridge|latitude/);
  });
});
