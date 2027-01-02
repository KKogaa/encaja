// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deliverResult, getBalance, getCredits } from "@/modules/credits/data";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Needs } from "@/modules/needs/schema";
import { requestFor, rankOwn } from "@/modules/shortlist/own-shortlist";
import { fakeDb } from "../../../tests/fake-db";
import { joinedHomes } from "../../../tests/joined-homes";
import { shortlistAnswer, type Payment } from "./shortlist-answer";

const fake = fakeDb();
const readCodes = vi.hoisted(() => vi.fn());
vi.mock("@/modules/extracto-homes/codes", () => ({
  readCurrentCodes: readCodes,
}));
const { readShared, readPhotos, readSales, readRate } = vi.hoisted(() => ({
  readRate: vi.fn(async (): Promise<object | null> => null),
  readSales: vi.fn(),
  readShared: vi.fn(),
  readPhotos: vi.fn(),
}));
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ hasVerifiedEmail: async () => true }));
vi.mock("@/modules/shared-listings/data", () => ({
  getActiveSharedListings: readShared,
  getExtractoPhotos: readPhotos,
}));
vi.mock("@/modules/extracto-homes/sales", () => ({
  getActiveExtractoSales: readSales,
}));
vi.mock("@/modules/districts/data", () => ({
  listDistricts: async () => [{ slug: "lince", name: "Lince" }],
}));
vi.mock("@/modules/exchange-rate/data", () => ({
  latestExchangeRate: readRate,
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
const ask = (payment?: Payment) => shortlistAnswer("renter", siteUrl, payment);

beforeEach(() => {
  fake.reset();
  fake.insert("search", { ownerId: "renter", needs });
  fake.insert("assistantLimit", { ownerId: "renter", dailyCredits: 5 });
  readShared.mockReset();
  readCodes.mockReset().mockImplementation(joinedHomes());
  share([home("test-agency"), home("extracto")]);
});

describe("shortlistAnswer", () => {
  it("never answers or saves the position of a home", async () => {
    const coordinates = {
      latitude: -12.123456,
      longitude: -77.654321,
      approximate: false,
    };
    share([{ ...home("extracto"), coordinates }]);

    const answer = await ask(pay);

    expect(answer).toContain("Inmobiliaria de Prueba");
    expect(JSON.stringify([answer, fake.rows("assistantResult")])).not.toMatch(
      /12\.123|77\.654/,
    );
  });

  it("charges for homes that allow assistants and saves the answer", async () => {
    const answer = await ask(pay);

    expect(answer).toContain("2. Tipo por confirmar en Lince");
    expect(answer).toMatch(
      /^Se cobró 1 crédito, que paga 10 listas\. Te quedan 9 listas\. Te quedan 2 créditos\./,
    );
    expect(await getBalance("renter")).toBe(2);
    expect(await ask(pay)).toContain("Resultado guardado el");
    expect(await getBalance("renter")).toBe(2);
    expect(readShared).toHaveBeenCalledWith({
      use: "assistant",
      rooms: false,
    });
    expect(readPhotos).not.toHaveBeenCalled();
  });

  it("still answers with five homes when more fit", async () => {
    share(Array.from({ length: 8 }, (_, n) => home(`source-${n}`, 1000 + n)));

    const answer = await ask(pay);

    expect(answer).toContain("5. Tipo por confirmar en Lince");
    expect(answer).not.toContain("6. Tipo por confirmar en Lince");
  });

  it.each([
    ["private_room", "1. Habitación privada en Lince\n"],
    ["shared_room", "1. Habitación compartida en Lince\n"],
    ["shared_unclear", "1. Tipo por confirmar en Lince\n"],
    [null, "1. Tipo por confirmar en Lince\n"],
    ["whole_home", "1. Depa entero en Lince\nCompartido por"],
  ])("says what is rented when it is %s", async (homeKind, text) => {
    fake.rows("search")[0]!.needs = { ...needs, homeKind: "either" };
    const shared = home("extracto");
    share([{ ...shared, facts: { ...shared.facts, homeKind } }]);

    expect(await ask(pay)).toContain(text);
  });

  it("includes room facts, missing ones as no indicado, and tenant condition as the advertiser's", async () => {
    fake.rows("search")[0]!.needs = { ...needs, homeKind: "room" };
    const shared = home("extracto");
    share([
      {
        ...shared,
        facts: {
          ...shared.facts,
          homeKind: "private_room",
          bathroom: "private",
          billsIncluded: "all",
          furnished: true,
          petsAllowed: false,
          minimumStayMonths: 6,
          currentHousemates: 2,
          maxOccupants: 3,
          tenantPreference: "solo mujeres",
        },
      },
    ]);

    const answer = await ask(pay);

    expect(answer).toContain("Habitación privada");
    expect(answer).toContain("El aviso pide: solo mujeres");
    expect(answer).toContain("Servicios incluidos: Sí");
    expect(answer).toContain("Baño: Privado");
    expect(answer).toContain("Amoblado: Sí");
    expect(answer).toContain("Mascotas: No");
    expect(answer).toContain("Estadía mínima: 6 meses");
    expect(answer).toContain("Personas en el depa: 2 (máximo 3)");
    expect(answer).toContain("Área, refrigeradora, lavadora: no indicado");
    expect(answer).not.toContain("Dormitorios");
  });

  it("marks unclear kind as no indicado in an either search and shows Indistinto", async () => {
    fake.rows("search")[0]!.needs = { ...needs, homeKind: "either" };
    const shared = home("extracto");
    share([
      { ...shared, code: "u", facts: { ...shared.facts, homeKind: null } },
      {
        ...shared,
        code: "r",
        facts: {
          ...shared.facts,
          homeKind: "shared_room",
          tenantPreference: "indistinto",
        },
      },
    ]);

    const answer = await ask(pay);

    expect(answer).toContain("Depa entero o habitación");
    expect(answer).toContain("A quién se alquila: Indistinto");
  });

  it("says the equipment that was asked for and what isn't stated", async () => {
    fake.rows("search")[0]!.needs = {
      ...needs,
      furnished: { priority: "must" },
      fridge: { priority: "must" },
      washingMachine: { priority: "nice" },
    };
    const shared = home("extracto");
    const facts = { ...shared.facts, furnished: true, washingMachine: true };
    share([{ ...shared, facts }]);

    const answer = await ask(pay);

    expect(answer).toContain("Está amoblado, con lavadora");
    expect(answer).toContain("Refrigeradora (obligatorio): no indicado");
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

    expect(
      answer.startsWith(
        `${notLoaded}\n\nGratis: ya pagaste esta lista.\n\n1. Tipo por confirmar en Lince`,
      ),
    ).toBe(true);
    expect(answer).not.toContain("2. Tipo por confirmar en Lince");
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
      expect(answer).not.toContain("1. Tipo por confirmar en Lince");
      expect(await getBalance("renter")).toBe(2);
    },
  );

  it.each([
    ["shows", joinedHomes({ A: "B" }), "Resultado guardado el"],
    ["doesn't call gone", async () => ({ status: "unavailable" }), notLoaded],
  ])(
    "%s a saved answer whose home has another code now",
    async (_, codes, text) => {
      await ask(pay);
      share([home("test-agency"), { ...home("extracto"), code: "B" }]);
      readCodes.mockImplementation(codes);

      expect(await ask(pay)).toContain(text);
      expect(await getBalance("renter")).toBe(2);
    },
  );

  it("reads extracto once for a saved answer during an outage", async () => {
    await ask(pay);
    share([home("test-agency")], true);
    readShared.mockClear();

    await ask(pay);

    expect(readShared).toHaveBeenCalledOnce();
  });

  it("shows a saved answer with a room, and reads the rooms only for it", async () => {
    const readings = () => readShared.mock.calls.map(([{ rooms }]) => rooms);
    readShared.mockImplementation(async ({ rooms }) => ({
      listings: rooms
        ? [home("test-agency"), home("extracto")]
        : [home("test-agency")],
      extractoUnavailable: false,
    }));
    await ask(pay);
    readShared.mockClear();
    await ask(pay);
    expect(readings()).toEqual([false]);

    fake.rows("search")[0]!.needs = { ...needs, homeKind: "either" };
    const room = { operationId: "operation-2" };
    await ask(room);
    readShared.mockClear();

    const answer = await ask(room);

    expect(answer).toContain("Resultado guardado el");
    expect(answer).toContain("2. Tipo por confirmar en Lince");
    expect(readings()).toEqual([false, true]);
  });

  const must = "Hay avisos que encajan. 1 crédito paga 10 listas nuevas.";
  const options = "https://example.com/opciones";
  const spend = (amount: number, byAssistant?: true, key = "spent") =>
    fake.insert("creditEntry", {
      ownerId: "renter",
      key,
      amount,
      byAssistant,
    });
  const dailyLimit = (dailyCredits: number) =>
    (fake.rows("assistantLimit")[0]!.dailyCredits = dailyCredits);

  it("says the cost, balance and no homes before the list is opened", async () => {
    const answer = await ask();

    expect(answer).toBe(
      `${must} Te quedan 3 créditos. Pregunta antes de abrirla con abrir_opciones, o ábrela en ${options}`,
    );
    expect(answer).not.toContain("Lince");
    expect(answer).not.toContain("S/");
    expect(answer).not.toContain("Aviso original:");
  });

  describe.each([
    ["for free", undefined],
    ["paying", pay],
  ])("asked %s", (_, payment) => {
    it("says the balance is what doesn't cover it", async () => {
      await getBalance("renter");
      spend(-3);

      expect(await ask(payment)).toBe(`${must} No tienes créditos.`);
    });

    it("says the daily limit of 0 is what doesn't cover it", async () => {
      dailyLimit(0);

      expect(await ask(payment)).toBe(
        `${must} Te quedan 3 créditos. Tu asistente no puede gastar créditos: ábrela en ${options}`,
      );
    });

    it("says today's limit is used", async () => {
      await getBalance("renter");
      dailyLimit(1);
      spend(-1, true);

      expect(await ask(payment)).toBe(
        `${must} Te quedan 2 créditos. Tu asistente ya gastó su límite de hoy, 1 crédito: ábrela en ${options} o cambia el límite en https://example.com/cuenta`,
      );
    });
  });

  it("never shows pack prices or a link to /creditos when out of credits or limited", async () => {
    await getBalance("renter");
    spend(-3);

    const outOfCredits = await ask();
    expect(outOfCredits).toBe(`${must} No tienes créditos.`);
    expect(outOfCredits).not.toContain("/creditos");
    expect(outOfCredits).not.toContain("S/");

    spend(2, undefined, "refunded");
    dailyLimit(1);
    spend(-1, true, "assistant-spent");

    const limited = await ask();
    expect(limited).not.toContain("/creditos");
    expect(limited).not.toContain("S/");
    expect(limited).toContain("/opciones");
    expect(limited).toContain("/cuenta");
  });

  const budget = (maxMonthly: number) =>
    (fake.rows("search")[0]!.needs = {
      ...needs,
      budget: { ...needs.budget, maxMonthly },
    });
  const open = (operation: number) =>
    ask({ operationId: `operation-${operation}` });
  const payOnSite = () =>
    deliverResult(
      "renter",
      { kind: "shortlist", request: requestFor(needs), pay: true },
      async () => "site",
    );

  it("tells a list left from a list already paid", async () => {
    await ask(pay);
    expect(await ask()).toMatch(/^Gratis: ya pagaste esta lista\./);

    budget(2500);

    expect(await ask()).toBe(
      `Hay avisos que encajan. Abrirla usa 1 de tus 9 listas, sin cobrar créditos. Te quedan 2 créditos. Pregunta antes de abrirla con abrir_opciones, o ábrela con el precio del sitio en ${options}`,
    );
    expect(await open(2)).toMatch(
      /^Gratis: usó 1 lista\. Te quedan 8 listas\./,
    );
    expect(await getBalance("renter")).toBe(2);

    for (const operation of [3, 4, 5, 6, 7, 8, 9]) {
      budget(2500 + operation);
      await open(operation);
    }
    budget(2600);
    expect(await ask()).toContain("Abrirla usa tu última lista");

    expect(await open(10)).toMatch(/^Gratis: usó tu última lista\./);
    budget(2700);
    expect(await open(11)).toMatch(/^Se cobró 1 crédito/);
    expect(await getBalance("renter")).toBe(1);
  });

  it.each([
    ["no balance", () => spend(-2)],
    ["today's limit used", () => dailyLimit(1)],
  ])("uses a list left with %s", async (_, block) => {
    await ask(pay);
    block();
    budget(2500);
    const balance = await getBalance("renter");

    expect(await open(2)).toMatch(/^Gratis: usó 1 lista\./);
    expect(await getBalance("renter")).toBe(balance);
  });

  it("uses nothing for a list paid on the site", async () => {
    await payOnSite();

    expect(await ask()).toMatch(
      /^Gratis: ya pagaste esta lista\.\n\n1\. Tipo por confirmar en Lince/,
    );
    expect(await ask(pay)).toMatch(/^Gratis: ya pagaste esta lista\./);
    expect(await getBalance("renter")).toBe(2);
  });

  it("leaves the site's included changes alone", async () => {
    await payOnSite();
    budget(2500);

    expect(await ask(pay)).toMatch(/^Se cobró 1 crédito/);
    expect(await getCredits("renter", "shortlist")).toMatchObject({
      freeRefinements: 3,
      paid: [requestFor(needs)],
    });
  });

  it("returns the saved answer for the same needs without id_operacion", async () => {
    await ask({ operationId: undefined });

    expect(await ask({ operationId: undefined })).toContain(
      "Resultado guardado el",
    );
    expect(await getBalance("renter")).toBe(2);
  });

  it("only looks at a list that isn't open", async () => {
    await ask();

    expect(fake.rows("creditEntry")).toMatchObject([{ key: "starting" }]);
    expect(fake.rows("creditResult")).toEqual([]);
    expect(fake.rows("creditReservation")).toEqual([]);
    expect(fake.rows("assistantResult")).toEqual([]);
  });

  it("uses nothing when the ranking fails", async () => {
    readShared.mockRejectedValue(new Error("down"));

    await expect(ask(pay)).rejects.toThrow("down");
    expect(await getBalance("renter")).toBe(3);
    expect(fake.rows("creditResult")).toEqual([]);
  });

  it("says no credits are left when the opening spends the last credit", async () => {
    await getBalance("renter");
    spend(-2);

    expect(await ask(pay)).toMatch(
      /^Se cobró 1 crédito, que paga 10 listas\. Te quedan 9 listas\. No tienes créditos\./,
    );
  });

  it("matches the site order and marks missing facts", async () => {
    fake.rows("search")[0]!.needs = {
      ...needs,
      petsAllowed: { priority: "must" },
    };
    const confirmed = {
      ...home("test-agency", 2200),
      code: "C1",
      facts: { ...home("test-agency", 2200).facts, petsAllowed: true },
    };
    const unknown = {
      ...home("test-agency", 2000),
      code: "U1",
      facts: { ...home("test-agency", 2000).facts, petsAllowed: null },
    };
    share([unknown, confirmed]);

    const { shortlist } = await rankOwn(
      "renter",
      fake.rows("search")[0]!.needs as Needs,
      "assistant",
    );
    const answer = await ask(pay);

    expect(shortlist.result.status).toBe("ranked");
    if (shortlist.result.status === "ranked") {
      expect(shortlist.result.matches).toHaveLength(2);
      expect(answer).toContain("1. Tipo por confirmar en Lince");
      expect(answer).toContain("2. Tipo por confirmar en Lince");
      expect(answer).toMatch(/Por confirmar|no indicado/i);
      const [firstPrice, secondPrice] = shortlist.result.matches.map((match) =>
        match.listing.facts.rent?.amount.toLocaleString("es-PE", {
          maximumFractionDigits: 0,
        }),
      );
      expect(firstPrice).toBeDefined();
      expect(secondPrice).toBeDefined();
      expect(firstPrice).not.toBe(secondPrice);
      expect(answer.indexOf(firstPrice!)).toBeLessThan(
        answer.indexOf(secondPrice!),
      );
    }
  });

  it("says nothing was charged when nothing fits", async () => {
    share([home("test-agency", 9000)]);

    expect(await ask(pay)).toMatch(/No se cobró nada\.$/);
  });
});

describe("shortlistAnswer with a search to buy", () => {
  const purchase = {
    operation: "buy",
    budget: { maxTotal: 150000, currency: "USD", priority: "must" },
    districts: { slugs: ["lince"], priority: "must" },
  };
  const sale = {
    code: "A",
    url: null,
    lastSeenAt: new Date(),
    facts: {
      propertyType: "apartment",
      salePrice: { amount: 120000, currency: "USD" },
      maintenance: null,
      areaM2: 65,
      builtAreaM2: null,
      ageYears: null,
      saleCondition: null,
      bedrooms: 2,
      district: "Lince",
      address: null,
      balcony: null,
      parking: null,
      petsAllowed: null,
      furnished: null,
    },
  };
  const source = { name: "Inmobiliaria de Prueba" };

  function sell(homes: object[], salesUnavailable = false) {
    readSales.mockResolvedValue({ homes, salesUnavailable, source });
  }

  const buy = (payment?: Payment) =>
    shortlistAnswer("renter", siteUrl, payment, "compra");

  beforeEach(() => {
    fake.rows("search")[0]!.needs = purchase;
    readSales.mockReset();
    sell([sale]);
  });

  function paste() {
    fake.insert("saleListing", {
      id: "mine",
      ownerId: "renter",
      facts: { ...sale.facts, salePrice: { amount: 99000, currency: "USD" } },
      providedByRenter: [],
      source: "pasted",
      permission: "none",
      sourceUrl: null,
    });
  }

  it.each([
    ["beside others", [sale]],
    ["alone", []],
  ])("shows again a paid list with a pasted sale %s", async (_, homes) => {
    sell(homes);
    paste();
    const payment = { operationId: "op-own" };
    const answer = () =>
      shortlistAnswer("renter", "https://encaja.test", payment, "compra");

    expect(await answer()).toContain("99,000");
    expect(await answer()).toContain("99,000");
  });

  it("sends homes for sale by total price, never as rent", async () => {
    const answer = await buy(pay);

    expect(answer).toContain(
      "En venta: Depa de 2\u00a0dormitorios, 65\u00a0m² totales. Lince",
    );
    expect(answer).toMatch(/Precio total: US\$\s120.000/);
    expect(answer).toContain("no un alquiler mensual");
    expect(answer).not.toMatch(/Alquiler:|Costo mensual/);
    expect(readSales).toHaveBeenCalledWith({ use: "assistant" });
    expect(readShared).not.toHaveBeenCalled();
  });

  const priced = (amount: number, currency: string) => ({
    ...sale,
    facts: { ...sale.facts, salePrice: { amount, currency } },
  });

  it("shows the converted total beside the published one", async () => {
    readRate.mockResolvedValueOnce({
      solesPerDollar: 3.5,
      date: new Date("2026-01-02"),
    });
    sell([priced(350000, "PEN")]);

    expect(await buy(pay)).toMatch(
      /Precio total: US\$\s100.000 \(el aviso dice S\/\s350.000\)/,
    );
  });

  it("keeps the published price when it can't be converted", async () => {
    sell([priced(350000, "PEN")]);

    expect(await buy(pay)).toMatch(/Precio total: S\/\s350.000\n/);
  });

  it("says nothing fits, without charging", async () => {
    sell([priced(200000, "USD")]);

    expect(await buy(pay)).toContain("Ningún aviso en venta encaja.");
    expect(await getBalance("renter")).toBe(3);
  });

  it("says when a home that may be gone was last seen", async () => {
    sell([{ ...sale, lastSeenAt: new Date("2026-01-05T12:00:00Z") }]);

    expect(await buy(pay)).toContain("Visto por última vez el 5 ene");
  });

  it("charges what a rental list costs, once", async () => {
    await buy(pay);
    const again = await buy(pay);

    expect(again).toContain("Resultado guardado el");
    expect(await getBalance("renter")).toBe(2);
  });

  it("offers a list that isn't open without sending homes", async () => {
    const answer = await buy();

    expect(answer).toContain("Hay avisos que encajan.");
    expect(answer).not.toContain("Precio total");
    expect(await getBalance("renter")).toBe(3);
  });

  it("says some are missing when the source doesn't allow assistants", async () => {
    readSales.mockResolvedValue({
      homes: [],
      salesUnavailable: false,
      source: null,
    });

    const answer = await buy(pay);

    expect(answer).toContain("que no permiten asistentes solo se ven en");
    expect(answer).not.toContain("Precio total:");
    expect(await getBalance("renter")).toBe(3);
  });

  it("shows a saved list whose home has another code now", async () => {
    await buy(pay);
    sell([{ ...sale, code: "B" }]);
    readCodes.mockImplementation(joinedHomes({ A: "B" }));

    expect(await buy(pay)).toContain("Resultado guardado el");
    expect(await getBalance("renter")).toBe(2);
  });

  it("hides a saved list once its homes can't be sent", async () => {
    await buy(pay);
    sell([]);

    expect(await buy(pay)).toContain("ya no se pueden mostrar");
  });

  it.each([
    ["a new list", false],
    ["a saved list", true],
  ])("charges nothing when sales can't be read, %s", async (_, opened) => {
    if (opened) await buy(pay);
    const balance = await getBalance("renter");
    sell([], true);

    expect(await buy(pay)).toBe(`${notLoaded} No se cobró nada.`);
    expect(await getBalance("renter")).toBe(balance);
  });

  it("sends no homes and charges nothing without the choice to buy", async () => {
    const answer = await ask(pay);

    expect(answer).toContain('operacion "compra"');
    expect(readSales).not.toHaveBeenCalled();
    expect(readShared).not.toHaveBeenCalled();
    expect(await getBalance("renter")).toBe(3);
  });

  it("sends nothing when a rental search is asked for homes for sale", async () => {
    fake.rows("search")[0]!.needs = needs;

    expect(await buy(pay)).toContain("es de alquiler");
    expect(readSales).not.toHaveBeenCalled();
    expect(await getBalance("renter")).toBe(3);
  });
});
