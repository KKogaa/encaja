// @vitest-environment node
import { LibsqlError } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { extractoSalesSourceId } from "@/modules/shared-listings/schema";
import { fakeDb } from "../../../tests/fake-db";
import { readExtractoSales } from "./data";
import { getActiveExtractoSales } from "./sales";

const client = vi.hoisted(() => ({
  create: vi.fn(),
  execute: vi.fn(),
  close: vi.fn(),
}));

vi.mock("@libsql/client", async (original) => ({
  ...(await original<typeof import("@libsql/client")>()),
  createClient: client.create,
}));

const fake = fakeDb();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));

const address = "libsql://invented-sales.example";
const token = "invented-token";

const saleRow = {
  code: "sale-1",
  url: "https://portal.example/venta/1",
  property_type: "apartment",
  sale_price_amount: 185000,
  sale_price_currency: "USD",
  maintenance_included: 0,
  maintenance_amount: 350,
  maintenance_currency: "PEN",
  area_m2: 92.5,
  built_area_m2: 80,
  age_years: 4,
  sale_condition: "resale",
  bedrooms: 3,
  district: "Lince",
  balcony: 1,
  parking: 1,
  pets_allowed: 0,
  furnished: 0,
  last_seen_at: "2026-12-24T10:30:00.000Z",
  address: "Av. Inventada 123",
  latitude: null,
  longitude: null,
  location_approximate: null,
};

const emptySaleRow = {
  ...Object.fromEntries(Object.keys(saleRow).map((column) => [column, null])),
  code: "sale-2",
  last_seen_at: saleRow.last_seen_at,
};

const sourceRecord = {
  id: extractoSalesSourceId,
  name: "Extracto Ventas Prueba",
  evidence: "Invented agreement",
  grantedOn: "2026-12-01",
  allowPhotos: false,
  allowPaidUse: false,
  allowAssistant: false,
};

const log = { warn: vi.fn(), error: vi.fn() };

function answers(...rows: unknown[]) {
  client.execute.mockResolvedValue({ rows });
}

function logged() {
  return JSON.stringify([log.warn.mock.calls, log.error.mock.calls]);
}

async function readSales() {
  const result = await readExtractoSales();
  if (result.status !== "read") throw new Error(result.status);
  return result.homes;
}

beforeEach(() => {
  fake.reset();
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
});

describe("readExtractoSales", () => {
  it("returns each sale home with its salePrice and no rent field", async () => {
    answers(saleRow);

    const homes = await readSales();

    expect(homes).toEqual([
      {
        code: "sale-1",
        url: "https://portal.example/venta/1",
        lastSeenAt: new Date("2026-12-24T10:30:00.000Z"),
        facts: {
          propertyType: "apartment",
          salePrice: { amount: 185000, currency: "USD" },
          maintenance: { amount: 350, currency: "PEN" },
          areaM2: 92.5,
          builtAreaM2: 80,
          ageYears: 4,
          saleCondition: "resale",
          bedrooms: 3,
          district: "Lince",
          balcony: true,
          parking: true,
          petsAllowed: false,
          furnished: false,
          address: "Av. Inventada 123",
        },
      },
    ]);
    expect("rent" in homes[0]!.facts).toBe(false);
    expect(client.close).toHaveBeenCalled();
  });

  it("queries only encaja_sales_v1 by its named columns", async () => {
    answers();

    await readSales();

    expect(client.execute).toHaveBeenCalledTimes(1);
    const [query] = client.execute.mock.calls[0] ?? [];
    expect(query).toBe(
      `SELECT ${Object.keys(saleRow).join(", ")} FROM encaja_sales_v1`,
    );
  });

  it("leaves every empty optional fact unknown", async () => {
    answers(emptySaleRow);

    const [home] = await readSales();

    expect(home?.url).toBeNull();
    expect(home?.facts).toEqual({
      propertyType: null,
      salePrice: null,
      maintenance: null,
      areaM2: null,
      builtAreaM2: null,
      ageYears: null,
      saleCondition: null,
      bedrooms: null,
      district: null,
      balcony: null,
      parking: null,
      petsAllowed: null,
      furnished: null,
      address: null,
    });
  });

  it.each([
    { sale_price_amount: null },
    { sale_price_amount: 0 },
    { sale_price_amount: -50000 },
    { sale_price_amount: "185000" },
    { sale_price_amount: Number.NaN },
    { sale_price_amount: Number.POSITIVE_INFINITY },
    { sale_price_currency: "EUR" },
    { sale_price_currency: 123 },
  ])("leaves salePrice unknown when invalid: %o", async (bad) => {
    answers({ ...saleRow, ...bad });

    const [home] = await readSales();

    expect(home?.code).toBe("sale-1");
    expect(home?.facts.salePrice).toBeNull();
  });

  it("keeps a valid amount with missing currency as unknown currency", async () => {
    answers({ ...saleRow, sale_price_currency: null });

    const [home] = await readSales();

    expect(home?.facts.salePrice).toEqual({ amount: 185000, currency: null });
  });

  it("trims blank district and address to null", async () => {
    answers({ ...saleRow, district: "   ", address: "  " });

    const [home] = await readSales();

    expect(home?.facts.district).toBeNull();
    expect(home?.facts.address).toBeNull();
  });

  it.each([
    { code: null },
    { code: " " },
    { property_type: "loft" },
    { sale_condition: "used" },
    { maintenance_currency: "EUR" },
    { area_m2: -1 },
    { built_area_m2: 0 },
    { age_years: -1 },
    { bedrooms: 1.5 },
    { balcony: 2 },
    { district: "x".repeat(61) },
    { last_seen_at: "yesterday" },
  ])("leaves out only the row with %o", async (bad) => {
    answers(saleRow, {
      ...saleRow,
      code: "sale-2",
      district: "Breña",
      address: "Calle Secreta 99",
      ...bad,
    });

    expect((await readSales()).map(({ code }) => code)).toEqual(["sale-1"]);
    expect(log.warn).toHaveBeenCalledWith("Extracto sales left out: 1");
    expect(logged()).not.toMatch(/sale-|Breña|Calle Secreta|portal/);
  });

  it.each(["x".repeat(201), "Lince, Lima"])(
    "keeps a sale home without the address %o",
    async (stated) => {
      answers({ ...saleRow, address: stated });

      const homes = await readSales();

      expect(homes.map(({ code }) => code)).toEqual(["sale-1"]);
      expect(homes[0]?.facts.address).toBeNull();
      expect(logged()).not.toContain(stated);
    },
  );

  it("keeps the home without an unsafe link", async () => {
    answers({ ...saleRow, url: "javascript:alert(1)" });

    expect(await readSales()).toMatchObject([{ code: "sale-1", url: null }]);
  });

  it("returns not-connected without opening a client when unset", async () => {
    vi.stubEnv("EXTRACTO_DATABASE_URL", "");
    vi.stubEnv("EXTRACTO_DATABASE_TOKEN", "");

    expect(await readExtractoSales()).toEqual({ status: "not-connected" });
    expect(client.create).not.toHaveBeenCalled();
  });

  it("returns unavailable and logs only the error kind when reading fails", async () => {
    client.execute.mockRejectedValue(
      new LibsqlError("no such table: encaja_sales_v1", "SQLITE_ERROR"),
    );

    expect(await readExtractoSales()).toEqual({ status: "unavailable" });
    expect(log.error).toHaveBeenCalledWith(
      "Extracto sales unavailable: SQLITE_ERROR",
    );
    expect(logged()).not.toContain(address);
    expect(logged()).not.toContain(token);
  });
});

describe("getActiveExtractoSales", () => {
  it("stays off when no extracto-sales permission record exists", async () => {
    expect(await getActiveExtractoSales({ use: "free" })).toEqual({
      homes: [],
      salesUnavailable: false,
      source: null,
    });
    expect(client.create).not.toHaveBeenCalled();
  });

  it("ignores the rental extracto permission record", async () => {
    fake.insert("listingSource", { ...sourceRecord, id: "extracto" });

    expect(await getActiveExtractoSales({ use: "free" })).toEqual({
      homes: [],
      salesUnavailable: false,
      source: null,
    });
    expect(client.create).not.toHaveBeenCalled();
  });

  it.each([
    ["ended", { expiresOn: new Date("2026-01-01") }],
    ["withdrawn", { withdrawnAt: new Date("2026-01-01") }],
  ])("does not read sales when the permission is %s", async (_, change) => {
    fake.insert("listingSource", { ...sourceRecord, ...change });

    expect(await getActiveExtractoSales({ use: "free" })).toEqual({
      homes: [],
      salesUnavailable: false,
      source: null,
    });
    expect(client.create).not.toHaveBeenCalled();
  });

  it.each([
    [false, false, ["free"]],
    [true, false, ["free", "paid"]],
    [false, true, ["free"]],
    [true, true, ["free", "paid", "assistant"]],
  ])(
    "gates reads by allowed use (paid %s, assistant %s)",
    async (allowPaidUse, allowAssistant, allowed) => {
      fake.insert("listingSource", {
        ...sourceRecord,
        allowPaidUse,
        allowAssistant,
      });
      answers(saleRow);

      for (const use of ["free", "paid", "assistant"] as const) {
        const result = await getActiveExtractoSales({ use });
        expect(result.homes).toHaveLength(allowed.includes(use) ? 1 : 0);
        expect(result.salesUnavailable).toBe(false);
      }
      expect(client.execute).toHaveBeenCalledTimes(allowed.length);
    },
  );

  it("reports salesUnavailable when encaja_sales_v1 cannot be read", async () => {
    fake.insert("listingSource", sourceRecord);
    client.execute.mockRejectedValue(
      new LibsqlError("no such table: encaja_sales_v1", "SQLITE_ERROR"),
    );

    expect(await getActiveExtractoSales({ use: "free" })).toEqual({
      homes: [],
      salesUnavailable: true,
      source: {
        name: sourceRecord.name,
        allows: { photos: false, paidUse: false, assistant: false },
      },
    });
  });

  it("returns empty without failure when not connected", async () => {
    fake.insert("listingSource", sourceRecord);
    vi.stubEnv("EXTRACTO_DATABASE_URL", "");
    vi.stubEnv("EXTRACTO_DATABASE_TOKEN", "");

    expect(await getActiveExtractoSales({ use: "free" })).toEqual({
      homes: [],
      salesUnavailable: false,
      notConnected: true,
      source: {
        name: sourceRecord.name,
        allows: { photos: false, paidUse: false, assistant: false },
      },
    });
  });
});

describe("the position of a home for sale", () => {
  const pair = { latitude: -12.1, longitude: -77.03 };

  it("reads the pair and the approximate mark", async () => {
    answers({ ...saleRow, ...pair, location_approximate: 1 });

    const [home] = await readSales();

    expect(home?.coordinates).toEqual({ ...pair, approximate: true });
  });

  it("reads the sales of a view that lacks the columns", async () => {
    vi.stubEnv("EXTRACTO_DATABASE_URL", "libsql://old-sales.example");
    client.execute.mockRejectedValueOnce(
      new LibsqlError("no such column: latitude", "SQLITE_ERROR"),
    );
    answers(saleRow);

    const [home] = await readSales();

    expect(home).not.toHaveProperty("coordinates");
    expect(client.execute).toHaveBeenCalledTimes(2);
  });
});
