// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getBalance } from "@/modules/credits/data";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Needs } from "@/modules/needs/schema";
import { fakeDb } from "../../../tests/fake-db";
import { shortlistAnswer } from "./shortlist-answer";

const fake = fakeDb();
const readShared = vi.hoisted(() => vi.fn());
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ hasVerifiedEmail: async () => true }));
vi.mock("@/modules/shared-listings/data", () => ({
  getActiveSharedListings: readShared,
}));
vi.mock("@/modules/districts/data", () => ({
  listDistricts: async () => [{ slug: "lince", name: "Lince" }],
}));
vi.mock("@/modules/exchange-rate/data", () => ({
  latestExchangeRate: async () => null,
}));

const needs: Needs = {
  budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};

function home(sourceId: string, amount = 2000) {
  return {
    sourceId,
    code: "A",
    facts: {
      ...nothingStated,
      rent: { amount, currency: "PEN" },
      maintenance: "included",
      district: "Lince",
    },
    url: null,
    source: { name: "Inmobiliaria de Prueba" },
    lastSeenAt: null,
  };
}

function share(listings: object[], extractoUnavailable = false) {
  readShared.mockResolvedValue({ listings, extractoUnavailable });
}

const siteUrl = "https://example.com";
const notLoaded =
  "No pudimos cargar todos los avisos compartidos. Vuelve a intentarlo en unos minutos.";
const pay = { operationId: "operation-1" };
const ask = (payment?: typeof pay) =>
  shortlistAnswer("renter", siteUrl, payment);

beforeEach(() => {
  fake.reset();
  fake.insert("search", { ownerId: "renter", needs });
  fake.insert("assistantLimit", { ownerId: "renter", dailyCredits: 5 });
  readShared.mockReset();
  share([home("test-agency"), home("extracto")]);
});

describe("shortlistAnswer", () => {
  it("charges for homes that allow assistants and saves the answer", async () => {
    const answer = await ask(pay);

    expect(answer).toContain("2. Lince");
    expect(await getBalance("renter")).toBe(2);
    expect(await ask(pay)).toContain("Resultado guardado el");
    expect(await getBalance("renter")).toBe(2);
    expect(readShared).toHaveBeenCalledWith({ use: "assistant" });
  });

  it.each([
    ["paying", pay],
    ["asking for free", undefined],
  ])("charges and saves nothing during an outage, %s", async (_, payment) => {
    share([home("test-agency")], true);

    expect(await ask(payment)).toBe(`${notLoaded} No se cobró nada.`);
    expect(await getBalance("renter")).toBe(3);
    expect(fake.rows("assistantResult")).toEqual([]);
  });

  it("still answers during an outage when no other home fits", async () => {
    share([home("test-agency", 9000)], true);

    const answer = await ask(pay);

    expect(answer).toContain(`${notLoaded}\n\nNinguno de estos avisos encaja.`);
    expect(await getBalance("renter")).toBe(3);
  });

  it("shows the other homes of a paid list during an outage", async () => {
    await ask(pay);
    share([home("test-agency")], true);

    const answer = await ask();

    expect(answer.startsWith(`${notLoaded}\n\n1. Lince`)).toBe(true);
    expect(answer).not.toContain("2. Lince");
  });

  it.each([
    ["not loaded", [home("test-agency")], true, notLoaded],
    ["withdrawn", [home("test-agency")], false, "ya no se pueden mostrar"],
    ["withdrawn elsewhere", [], true, "ya no se pueden mostrar"],
  ])(
    "hides a saved answer with a home that is %s",
    async (_, homes, extractoUnavailable, text) => {
      await ask(pay);
      share(homes, extractoUnavailable);

      const answer = await ask(pay);

      expect(answer).toContain(text);
      expect(answer).toContain("No se cobró nada.");
      expect(answer).not.toContain("1. Lince");
      expect(await getBalance("renter")).toBe(2);
    },
  );
});
