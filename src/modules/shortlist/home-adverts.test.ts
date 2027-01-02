import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SharedSource } from "@/modules/listings/schema";
import { advertsFor } from "./home-adverts";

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
const lead = "https://uno.example/aviso/1";
const source: SharedSource = { url: lead };
const home = { id: "extracto/aaa", source };

function row(url: string, amount: number | null, code = "aaa") {
  const site = new URL(url).hostname;
  return {
    code,
    site,
    url,
    price_amount: amount,
    price_currency: amount ? "PEN" : null,
  };
}

async function listed(...rows: unknown[]) {
  client.execute.mockResolvedValue({ rows });
  return (await advertsFor([home]))(home).source;
}

beforeEach(() => {
  vi.stubEnv("EXTRACTO_DATABASE_URL", "libsql://homes.invented.example");
  vi.stubEnv("EXTRACTO_DATABASE_TOKEN", "invented-token");
  vi.spyOn(console, "error").mockImplementation(log);
  client.create.mockReturnValue(client);
});

afterEach(() => {
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/invented|aviso/);
  vi.resetAllMocks();
});

describe("the adverts of a shared home", () => {
  it("leaves a home with one advert as it was", async () => {
    expect(await listed(row(lead, 2000))).toEqual({ url: lead });
  });

  it("lists several, the card's own first, without equal rents", async () => {
    const other = "https://dos.example/aviso/2";

    expect(await listed(row(other, 2000), row(lead, 2000))).toEqual({
      url: lead,
      adverts: [
        { site: "uno.example", url: lead },
        { site: "dos.example", url: other },
      ],
    });
  });

  it("gives each rent when they differ, and one row per link", async () => {
    const twice = "https://uno.example/aviso/3";

    const { adverts } = await listed(
      row(lead, 2000),
      row(lead, 2000),
      row(twice, 2100),
      row("https://tres.example/4", null),
    );

    expect(adverts?.map(({ url, price }) => [url, price?.amount])).toEqual([
      [lead, 2000],
      [twice, 2100],
      ["https://tres.example/4", undefined],
    ]);
  });

  it("keeps the single link when the read fails", async () => {
    client.execute.mockRejectedValue(new Error("invented failure"));

    const addAdverts = await advertsFor([home]);

    expect(addAdverts(home)).toBe(home);
    expect(log).toHaveBeenCalledOnce();
  });

  it("reads nothing for a home without a link or from elsewhere", async () => {
    const hidden = { id: "extracto/aaa", source: { url: null } };
    const elsewhere = { id: "test-agency/aaa", source: { url: lead } };

    await advertsFor([hidden, elsewhere]);

    expect(client.execute).not.toHaveBeenCalled();
  });
});
