import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/server/db";
import { latestExchangeRate } from "./data";

function publish(...days: [name: string, value: string][]) {
  const periods = days.map(([name, value]) => ({ name, values: [value] }));
  return vi.fn(async () => Response.json({ config: {}, periods }));
}

describe("latestExchangeRate", () => {
  beforeEach(async () => {
    vi.unstubAllEnvs();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await getDb().exchangeRate.deleteMany();
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await getDb().exchangeRate.deleteMany();
    await getDb().$disconnect();
  });

  it("takes the latest published rate and skips days without one", async () => {
    const fetchMock = publish(
      ["30.Set.26", "3.437"],
      ["07.Dic.26", "3.472"],
      ["08.Dic.26", "n.d."],
    );
    vi.stubGlobal("fetch", fetchMock);

    expect(await latestExchangeRate()).toEqual({
      date: "2026-12-07",
      solesPerDollar: 3.472,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("PD04640PD"),
      expect.anything(),
    );
  });

  it("reads the rate when BCRP prints a server notice after it", async () => {
    const periods = [{ name: "21.Dic.26", values: ["3.481"] }];
    const body = `${JSON.stringify({ periods })}\n<br />\n<b>Notice</b>: Undefined offset`;
    vi.stubGlobal("fetch", async () => new Response(body));

    expect(await latestExchangeRate()).toEqual({
      date: "2026-12-21",
      solesPerDollar: 3.481,
    });
  });

  it.each([
    ["cannot be reached", () => Promise.reject(new TypeError("fetch failed"))],
    ["fails", async () => new Response(null, { status: 503 })],
    ["answers with a web page", async () => new Response("<html></html>")],
    ["changes its format", publish(["2026-12-22", "3.5"])],
    ["publishes a rate of zero", publish(["22.Dic.26", "0"])],
    ["has no rate for any day", publish(["22.Dic.26", "n.d."])],
  ])(
    "uses the stored rate with its date when BCRP %s",
    async (_case, answer) => {
      vi.stubGlobal("fetch", publish(["30.Set.26", "3.437"]));
      await latestExchangeRate();
      vi.stubGlobal("fetch", publish(["21.Dic.26", "3.481"]));
      await latestExchangeRate();
      vi.stubGlobal("fetch", answer);

      expect(await latestExchangeRate()).toEqual({
        date: "2026-12-21",
        solesPerDollar: 3.481,
      });
    },
  );

  it("reads the address from the configuration", async () => {
    const fetchMock = publish(["21.Dic.26", "3.481"]);
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("BCRP_RATE_URL", "https://rates.example.com/series");
    await latestExchangeRate();

    expect(fetchMock).toHaveBeenCalledWith(
      "https://rates.example.com/series",
      expect.anything(),
    );
  });

  it("uses the stored rate when the configured address is not valid", async () => {
    vi.stubGlobal("fetch", publish(["21.Dic.26", "3.481"]));
    await latestExchangeRate();
    vi.stubEnv("BCRP_RATE_URL", "not a link");

    expect(await latestExchangeRate()).toMatchObject({ date: "2026-12-21" });
  });

  it("has no rate when BCRP fails and none is stored", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("fetch failed")));

    expect(await latestExchangeRate()).toBeNull();
  });
});
