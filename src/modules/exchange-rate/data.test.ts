// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "../../../tests/fake-db";
import { fetchPublishedRate } from "./bcrp";
import { latestExchangeRate } from "./data";

const fake = fakeDb();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("./bcrp", () => ({ fetchPublishedRate: vi.fn() }));

const published = { date: "2026-12-23", solesPerDollar: 3.7 };
const row = { date: new Date("2026-12-23"), solesPerDollar: 3.7 };

beforeEach(() => {
  fake.reset();
  vi.mocked(fetchPublishedRate).mockResolvedValue(published);
});

describe("latestExchangeRate", () => {
  it("stores the published rate once", async () => {
    expect(await latestExchangeRate()).toEqual(published);
    await latestExchangeRate();

    expect(fake.rows("exchangeRate")).toMatchObject([row]);
  });

  it("writes nothing when that date is already stored", async () => {
    await latestExchangeRate();
    vi.mocked(fetchPublishedRate).mockResolvedValue({
      ...published,
      solesPerDollar: 3.8,
    });

    await latestExchangeRate();

    expect(fake.rows("exchangeRate")).toMatchObject([row]);
  });
});
