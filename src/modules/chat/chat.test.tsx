import { EventType } from "@ag-ui/core";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  onTestFinished,
} from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Listing } from "@/modules/listings/schema";
import { StartNeeds } from "@/modules/needs/start-needs";
import type { Needs, PurchaseNeeds } from "@/modules/needs/schema";
import { rankSales } from "@/modules/shortlist/rank-sales";
import { nothingLeftOut } from "@/modules/shortlist/rank-listings";
import { orderExplanation } from "@/modules/shortlist/rank-reason";
import { encodeEvent, type ChatEvent } from "./events";

const router = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const districts = [
  { slug: "lince", name: "Lince" },
  { slug: "jesus-maria", name: "Jesús María" },
];

const needs: Needs = {
  budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
  bedrooms: { min: 2, priority: "must" },
  balcony: { priority: "nice" },
};

const sharedHome = (code: string, rent: number, district = "Lince") => ({
  id: `test-agency/${code}`,
  facts: {
    ...nothingStated,
    rent: { amount: rent, currency: "PEN" as const },
    maintenance: "included" as const,
    district,
    bedrooms: 2,
    balcony: true,
  },
  source: { url: null },
  sharedBy: "Inmobiliaria Ejemplo",
});

const ownListing = (rent: number): Listing => ({
  facts: {
    ...nothingStated,
    rent: { amount: rent, currency: "PEN" },
    maintenance: "included",
    district: "Lince",
    bedrooms: 2,
    balcony: true,
  },
  providedByRenter: [],
  source: { kind: "pasted", permission: "none", url: null },
});

function sseResponse(events: ChatEvent[], status = 200): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      events.forEach((event) =>
        controller.enqueue(encoder.encode(encodeEvent(event))),
      );
      controller.close();
    },
  });
  return new Response(body, {
    status,
    headers: { "Content-Type": "text/event-stream; charset=utf-8" },
  });
}

function selectionEvents(overrides: Record<string, unknown> = {}): ChatEvent[] {
  return [
    {
      type: EventType.RUN_STARTED,
      threadId: "t1",
      runId: "r1",
      protocolVersion: "1.0",
    },
    { type: EventType.STEP_STARTED, stepName: "read" },
    {
      type: EventType.STATE_SNAPSHOT,
      snapshot: {
        understood: {
          draft: needs,
          uncovered: ["Barranco"],
          ignored: ["cerca del parque"],
        },
      },
    },
    { type: EventType.STEP_FINISHED, stepName: "read" },
    { type: EventType.STEP_STARTED, stepName: "search" },
    {
      type: EventType.STATE_SNAPSHOT,
      snapshot: {
        understood: {
          draft: needs,
          uncovered: ["Barranco"],
          ignored: ["cerca del parque"],
        },
        result: {
          status: "selection",
          needs,
          homes: [sharedHome("A", 1900), sharedHome("B", 2300)],
          leftOut: nothingLeftOut,
          extractoUnavailable: false,
          rate: null,
          ...overrides,
        },
      },
    },
    { type: EventType.STEP_FINISHED, stepName: "search" },
    {
      type: EventType.RUN_FINISHED,
      threadId: "t1",
      runId: "r1",
      outcome: { type: "success" },
    },
  ];
}

const text = "2 cuartos en Lince hasta 2500, ojalá con balcón";

function renderChat(explain = vi.fn(async () => [])) {
  return render(
    <StartNeeds districts={districts} explain={explain} maxTextLength={600} />,
  );
}

function field() {
  return screen.getByRole<HTMLInputElement>("textbox", { name: "Mensaje" });
}

function say(message: string) {
  fireEvent.change(field(), { target: { value: message } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
}

function sendFirst() {
  say(text);
}

function kept(key: string) {
  return JSON.parse(window.sessionStorage.getItem(key) ?? "null");
}

const failedRun = (): ChatEvent[] => [
  {
    type: EventType.RUN_STARTED,
    threadId: "t1",
    runId: "r1",
    protocolVersion: "1.0",
  },
  {
    type: EventType.RUN_ERROR,
    message: "The run failed",
    code: "read_failed",
  },
];

const questionRun = (): ChatEvent[] => [
  {
    type: EventType.RUN_STARTED,
    threadId: "t1",
    runId: "r1",
    protocolVersion: "1.0",
  },
  {
    type: EventType.RUN_FINISHED,
    threadId: "t1",
    runId: "r1",
    outcome: {
      type: "interrupt",
      interrupts: [
        {
          id: "int-1",
          reason: "input_required",
          message: "¿Cuánto puedes pagar al mes, como máximo?",
        },
      ],
    },
  },
];

describe("Chat on / (signed out)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    router.push.mockReset();
    router.replace.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows five rooms of a longer list and the rest on request, with no new request", async () => {
    const rooms = Array.from({ length: 22 }, (_, n) => {
      const shared = sharedHome(`R${n}`, 1000 + n);
      return {
        ...shared,
        facts: { ...shared.facts, homeKind: "private_room" as const },
      };
    });
    const fetchMock = vi.fn(async () =>
      sseResponse(
        selectionEvents({
          needs: { ...needs, homeKind: "room" },
          homes: rooms,
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const cards = () =>
      screen
        .getAllByRole("heading", { level: 2 })
        .filter((heading) => heading.closest("li"));

    renderChat();
    sendFirst();

    expect(
      await screen.findByText("Estos 5 avisos encajan mejor."),
    ).toBeDefined();
    expect(cards()).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: "Ver 15 más" }));

    expect(cards()).toHaveLength(20);
    expect(screen.queryByText("No usa créditos.")).toBeNull();
    expect(screen.getByText("Estos 5 avisos encajan mejor.")).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("links a shared home to its coordinates on Google Maps", async () => {
    const coordinates = {
      latitude: -12.000001,
      longitude: -77.000002,
      approximate: false,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        sseResponse(
          selectionEvents({
            homes: [{ ...sharedHome("A", 1900), coordinates }],
          }),
        ),
      ),
    );
    renderChat();
    sendFirst();

    const link = await screen.findByRole("link", { name: /Google Maps/ });
    expect(new URL(link.getAttribute("href")!).searchParams.get("query")).toBe(
      "-12.000001,-77.000002",
    );
  });

  it("counts five homes for sale and offers the rest", async () => {
    const buying: PurchaseNeeds = {
      operation: "buy",
      budget: { maxTotal: 200000, currency: "USD", priority: "must" },
      districts: { slugs: ["lince"], priority: "must" },
    };
    const sales = rankSales({
      needs: buying,
      listings: Array.from({ length: 22 }, (_, n) => ({
        id: `S${n}`,
        facts: {
          propertyType: "apartment" as const,
          salePrice: { amount: 100000 + n, currency: "USD" as const },
          maintenance: null,
          areaM2: 80,
          builtAreaM2: null,
          ageYears: null,
          saleCondition: null,
          bedrooms: 2,
          district: "Lince",
          balcony: null,
          parking: null,
          petsAllowed: null,
          furnished: null,
          address: null,
        },
        source: { url: null },
        sharedBy: "Inmobiliaria de Prueba",
      })),
      districts,
      rate: null,
      limit: 20,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        sseResponse(selectionEvents({ status: "sales", needs: buying, sales })),
      ),
    );

    renderChat();
    sendFirst();

    expect(
      await screen.findByText("Estos 5 avisos en venta encajan mejor."),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: "Ver 15 más" })).toBeDefined();
  });

  it("shows ranked homes with own listings merged and never sent, saves needs, and stays open", async () => {
    window.localStorage.setItem(
      "encaja:listings:v1",
      JSON.stringify([ownListing(1500)]),
    );
    const fetchMock = vi.fn(async () => sseResponse(selectionEvents()));
    vi.stubGlobal("fetch", fetchMock);

    renderChat();
    sendFirst();

    expect(
      await screen.findByText("Estos 3 avisos encajan mejor."),
    ).toBeDefined();
    expect(
      screen.getAllByRole("status").map((node) => node.textContent),
    ).toEqual([
      "Aún no cubrimos: Barranco.",
      "No lo tomamos en cuenta: cerca del parque.",
      "Estos 3 avisos encajan mejor.",
    ]);
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent)
        .slice(0, 2),
    ).toEqual(["Entendimos", "Cómo los ordenamos"]);
    expect(screen.getByText(orderExplanation)).toBeDefined();
    expect(
      screen.getByText(
        "Cumple todo lo que pediste y es el más barato de los que lo cumplen.",
      ),
    ).toBeDefined();
    expect(field().value).toBe("");
    const costs = screen
      .getAllByRole("heading", { level: 2 })
      .filter(
        (heading) =>
          heading.textContent === "Tipo por confirmar, 2\u00a0dormitorios",
      )
      .map(
        (heading) => heading.closest("li")?.querySelector("dd")?.textContent,
      );
    expect(costs).toEqual(["S/ 1,500", "S/ 1,900", "S/ 2,300"]);

    expect(screen.getByText("Aún no cubrimos: Barranco.")).toBeDefined();
    expect(
      screen.getByText("No lo tomamos en cuenta: cerca del parque."),
    ).toBeDefined();
    expect(
      screen
        .getByRole("link", { name: "Corregir en el formulario" })
        .getAttribute("href"),
    ).toBe("/necesidades?editar=1");
    expect(
      screen
        .getByRole("link", { name: "Comparar o agregar avisos" })
        .getAttribute("href"),
    ).toBe("/opciones");

    const init = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(init[0]).toBe("/api/chat");
    expect(String(init[1].body)).not.toContain("1500");
    expect(
      JSON.parse(window.localStorage.getItem("encaja:needs:v1") ?? ""),
    ).toEqual(needs);
    expect(window.sessionStorage.getItem("encaja:described:v1")).toBeNull();
    expect(
      screen.getByRole("region", { name: "Búsqueda de opciones" }),
    ).toBeDefined();
  });

  it("asks one question, focuses the message field, and sends the answer as resume", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        sseResponse([
          {
            type: EventType.RUN_STARTED,
            threadId: "t1",
            runId: "r1",
            protocolVersion: "1.0",
          },
          { type: EventType.STEP_STARTED, stepName: "read" },
          {
            type: EventType.STATE_SNAPSHOT,
            snapshot: {
              understood: {
                draft: { districts: { slugs: ["lince"], priority: "must" } },
                uncovered: [],
                ignored: [],
              },
            },
          },
          { type: EventType.STEP_FINISHED, stepName: "read" },
          {
            type: EventType.RUN_FINISHED,
            threadId: "t1",
            runId: "r1",
            outcome: {
              type: "interrupt",
              interrupts: [
                {
                  id: "int-1",
                  reason: "input_required",
                  message: "¿Cuánto puedes pagar al mes, como máximo?",
                },
              ],
            },
          },
        ]),
      )
      .mockResolvedValueOnce(sseResponse(selectionEvents()));
    vi.stubGlobal("fetch", fetchMock);

    renderChat();
    sendFirst();

    const question = await screen.findByText(
      "¿Cuánto puedes pagar al mes, como máximo?",
    );
    await waitFor(() => expect(document.activeElement).toBe(field()));
    expect(field().getAttribute("aria-describedby")).toContain(question.id);
    expect(field().value).toBe("");

    say("2500 soles");

    expect(
      await screen.findByText("Estos 2 avisos encajan mejor."),
    ).toBeDefined();
    const secondCall = fetchMock.mock.calls[1] as unknown as [
      string,
      RequestInit,
    ];
    expect(JSON.parse(String(secondCall[1].body))).toMatchObject({
      messages: [{ role: "user", content: text }],
      resume: [
        {
          interruptId: "int-1",
          status: "resolved",
          payload: {
            question: "¿Cuánto puedes pagar al mes, como máximo?",
            answer: "2500 soles",
          },
        },
      ],
    });
  });

  it("saves the partial reading and links to the form when incomplete", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        sseResponse([
          {
            type: EventType.RUN_STARTED,
            threadId: "t1",
            runId: "r1",
            protocolVersion: "1.0",
          },
          {
            type: EventType.STATE_SNAPSHOT,
            snapshot: {
              understood: {
                draft: { districts: { slugs: ["lince"], priority: "must" } },
                uncovered: [],
                ignored: [],
              },
              result: { status: "incomplete", missing: ["budget"] },
            },
          },
          {
            type: EventType.RUN_FINISHED,
            threadId: "t1",
            runId: "r1",
            outcome: { type: "success" },
          },
        ]),
      ),
    );

    renderChat();
    sendFirst();

    expect(
      await screen.findByText("Aún nos falta tu presupuesto."),
    ).toBeDefined();
    expect(
      screen
        .getByRole("link", { name: "Llenar el formulario" })
        .getAttribute("href"),
    ).toBe("/necesidades");
    expect(router.push).not.toHaveBeenCalled();
    expect(
      JSON.parse(window.sessionStorage.getItem("encaja:described:v1") ?? ""),
    ).toMatchObject({
      text,
      reading: {
        status: "read",
        draft: { districts: { slugs: ["lince"], priority: "must" } },
      },
    });
  });

  it("names the other districts that have a match", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        sseResponse(
          selectionEvents({
            homes: [],
            leftOut: {
              total: 1,
              excluded: { districts: 1 },
              converts: false,
            },
            alternatives: {
              wholeHomes: 0,
              districts: [{ slug: "lince", homes: 1 }],
            },
          }),
        ),
      ),
    );
    renderChat();
    sendFirst();

    expect(
      await screen.findByText(/En Lince sí hay avisos que encajan\.$/),
    ).toBeDefined();
  });

  it("says that nothing fits when there is no home of the asked kind", async () => {
    const asked = { ...needs, homeKind: "room" };
    const elsewhere = sharedHome("A", 950, "Barranco");
    const room = {
      ...elsewhere,
      facts: { ...elsewhere.facts, homeKind: "private_room" as const },
    };
    for (const homes of [[], [room]]) {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () =>
          sseResponse(selectionEvents({ needs: asked, homes })),
        ),
      );
      const view = renderChat();
      sendFirst();

      expect(
        await screen.findByText("No encontramos habitaciones en Lince."),
      ).toBeDefined();
      expect(screen.queryByText("Aún no tienes avisos.")).toBeNull();
      expect(screen.queryByText(/Lo que más descartó/)).toBeNull();
      view.unmount();
      window.localStorage.clear();
    }
  });

  it("shows nothing fits and no homes states clearly", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        sseResponse(
          selectionEvents({
            homes: [sharedHome("A", 4000)],
          }),
        ),
      ),
    );
    const view = renderChat();
    sendFirst();

    expect(
      await screen.findByText("Ningún aviso encaja en Lince hasta S/ 2,500."),
    ).toBeDefined();
    expect(
      screen.getByText("Lo que más descartó: Presupuesto (1 de 1)."),
    ).toBeDefined();
    view.unmount();

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => sseResponse(selectionEvents({ homes: [] }))),
    );
    window.localStorage.clear();
    renderChat();
    sendFirst();

    expect(await screen.findByText("Aún no tienes avisos.")).toBeDefined();
    expect(
      screen
        .getByRole("link", { name: "Agregar un aviso" })
        .getAttribute("href"),
    ).toBe("/avisos");
  });

  it("keeps the text and retries with a new runId after a read failure", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        sseResponse([
          {
            type: EventType.RUN_STARTED,
            threadId: "t1",
            runId: "r1",
            protocolVersion: "1.0",
          },
          {
            type: EventType.RUN_ERROR,
            message: "The run failed",
            code: "read_failed",
          },
        ]),
      )
      .mockResolvedValueOnce(sseResponse(selectionEvents()));
    vi.stubGlobal("fetch", fetchMock);

    renderChat();
    sendFirst();

    expect((await screen.findByRole("alert")).textContent).toBe(
      "No pudimos leerlo.",
    );
    expect(
      JSON.parse(window.sessionStorage.getItem("encaja:described:v1") ?? "")
        .text,
    ).toBe(text);

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(
      await screen.findByText("Estos 2 avisos encajan mejor."),
    ).toBeDefined();

    const firstBody = JSON.parse(
      String(
        (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body,
      ),
    );
    const secondBody = JSON.parse(
      String(
        (fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].body,
      ),
    );
    expect(secondBody.threadId).toBe(firstBody.threadId);
    expect(secondBody.runId).not.toBe(firstBody.runId);
  });

  it("shows the slow notice after 8 seconds without homes", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {})),
    );

    renderChat();
    sendFirst();

    expect(screen.queryByText("Está tardando más de lo normal.")).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(8_000);
    });
    expect(screen.getByText("Está tardando más de lo normal.")).toBeDefined();
  });

  it("handles 429 and 409 responses while keeping the text", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ code: "limited" }), { status: 429 }),
      ),
    );
    const first = renderChat();
    sendFirst();

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Hiciste muchos pedidos seguidos. Espera un momento e inténtalo otra vez.",
    );
    expect(
      JSON.parse(window.sessionStorage.getItem("encaja:described:v1") ?? "")
        .text,
    ).toBe(text);
    first.unmount();

    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ code: "reload" }), { status: 409 }),
      ),
    );
    renderChat();
    sendFirst();

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Actualizamos encaja. Recarga la página: tu texto se conserva.",
    );
    expect(screen.getByRole("button", { name: "Recargar" })).toBeDefined();
    expect(
      JSON.parse(window.sessionStorage.getItem("encaja:described:v1") ?? "")
        .text,
    ).toBe(text);
  });

  it("keeps homes with reasons when ordering fails and warns if shared homes are missing", async () => {
    const explain = vi.fn().mockRejectedValue(new Error("offline"));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        sseResponse(selectionEvents({ extractoUnavailable: true })),
      ),
    );

    renderChat(explain);
    sendFirst();

    expect(
      await screen.findByText("Estos 2 avisos encajan mejor."),
    ).toBeDefined();
    expect(screen.getByRole("alert").textContent).toBe(
      "No pudimos cargar todos los avisos compartidos. Vuelve a intentarlo en unos minutos.",
    );
    const sharedHeadings = screen
      .getAllByRole("heading", { level: 2 })
      .filter(
        (heading) =>
          heading.textContent === "Tipo por confirmar, 2\u00a0dormitorios",
      );
    expect(sharedHeadings).toHaveLength(2);
    expect(
      screen.getAllByText(/S\/ (1,900|2,300)/).length,
    ).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText("No pudimos ordenar")).toBeNull();
  });

  it("shows the unreadable own listings error once, and warns when saving fails", async () => {
    window.localStorage.setItem("encaja:listings:v1", "{broken");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => sseResponse(selectionEvents())),
    );
    const first = renderChat();
    sendFirst();

    const alerts = await screen.findAllByRole("alert");
    expect(alerts.map((node) => node.textContent)).toEqual([
      "No pudimos leer los avisos de este navegador.",
    ]);
    expect(
      screen.getAllByText("No pudimos leer los avisos de este navegador."),
    ).toHaveLength(1);
    first.unmount();

    window.localStorage.clear();
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    renderChat();
    sendFirst();

    expect(
      await screen.findByText("Tu navegador no permite guardar."),
    ).toBeDefined();
    expect(
      await screen.findByText("Estos 2 avisos encajan mejor."),
    ).toBeDefined();
    warnSpy.mockRestore();
  });

  it("saves the partial reading when correcting in the form while searching", async () => {
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            encodeEvent({
              type: EventType.RUN_STARTED,
              threadId: "t1",
              runId: "r1",
              protocolVersion: "1.0",
            }),
          ),
        );
        controller.enqueue(
          encoder.encode(
            encodeEvent({ type: EventType.STEP_STARTED, stepName: "read" }),
          ),
        );
        controller.enqueue(
          encoder.encode(
            encodeEvent({
              type: EventType.STATE_SNAPSHOT,
              snapshot: {
                understood: {
                  draft: needs,
                  uncovered: ["Barranco"],
                  ignored: [],
                },
              },
            }),
          ),
        );
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(body, {
            status: 200,
            headers: { "Content-Type": "text/event-stream; charset=utf-8" },
          }),
      ),
    );

    renderChat();
    sendFirst();

    const editLink = await screen.findByRole("link", {
      name: "Corregir en el formulario",
    });
    expect(editLink.getAttribute("href")).toBe("/necesidades");
    fireEvent.click(editLink);

    expect(
      JSON.parse(window.sessionStorage.getItem("encaja:described:v1") ?? ""),
    ).toMatchObject({
      text,
      reading: {
        status: "read",
        draft: needs,
        uncovered: ["Barranco"],
        ignored: [],
      },
    });
  });

  it("shows Cambiamos before new homes, collapses the earlier turn, and sends only one message with current stored needs", async () => {
    const cheaperNeeds: Needs = {
      ...needs,
      budget: { maxMonthly: 2250, currency: "PEN", priority: "must" },
    };
    const externallyEditedNeeds: Needs = {
      ...needs,
      budget: { maxMonthly: 2800, currency: "PEN", priority: "must" },
    };
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(sseResponse(selectionEvents()))
      .mockResolvedValueOnce(
        sseResponse([
          {
            type: EventType.RUN_STARTED,
            threadId: "t1",
            runId: "r2",
            protocolVersion: "1.0",
          },
          { type: EventType.STEP_STARTED, stepName: "read" },
          {
            type: EventType.STATE_SNAPSHOT,
            snapshot: {
              understood: { draft: cheaperNeeds, uncovered: [], ignored: [] },
              notes: [],
            },
          },
          { type: EventType.STEP_FINISHED, stepName: "read" },
          { type: EventType.STEP_STARTED, stepName: "search" },
          {
            type: EventType.STATE_SNAPSHOT,
            snapshot: {
              understood: { draft: cheaperNeeds, uncovered: [], ignored: [] },
              notes: [],
              result: {
                status: "selection",
                needs: cheaperNeeds,
                homes: [sharedHome("A", 1900)],
                leftOut: nothingLeftOut,
                extractoUnavailable: false,
                rate: null,
              },
            },
          },
          { type: EventType.STEP_FINISHED, stepName: "search" },
          {
            type: EventType.RUN_FINISHED,
            threadId: "t1",
            runId: "r2",
            outcome: { type: "success" },
          },
        ]),
      );
    vi.stubGlobal("fetch", fetchMock);

    renderChat();
    sendFirst();

    await screen.findByText("Estos 2 avisos encajan mejor.");
    window.localStorage.setItem(
      "encaja:needs:v1",
      JSON.stringify(externallyEditedNeeds),
    );

    say("más barato");

    const changed = await screen.findByRole("status", { name: "Qué cambió" });
    expect(changed.textContent).toContain("Cambiamos");
    expect(changed.textContent).toContain(
      "Presupuesto: S/ 2,800 (obligatorio) → S/ 2,250 (obligatorio)",
    );
    expect(await screen.findByText("Solo este aviso encaja.")).toBeDefined();
    expect(
      screen.getByText("Estos 2 avisos encajan mejor.").className,
    ).toContain("text-muted");

    const sentBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(sentBody.messages).toEqual([
      { role: "user", content: "más barato" },
    ]);
    expect(sentBody.state).toEqual({ needs: externallyEditedNeeds });
    expect(sentBody.forwardedProps.intent).toBe("change");
  });

  it("keeps homes, needs, and follow-up text when a follow-up fails, is rate limited, or returns 409", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(sseResponse(selectionEvents()))
      .mockResolvedValueOnce(
        sseResponse([
          {
            type: EventType.RUN_STARTED,
            threadId: "t1",
            runId: "r2",
            protocolVersion: "1.0",
          },
          { type: EventType.STEP_STARTED, stepName: "read" },
          { type: EventType.STEP_FINISHED, stepName: "read" },
          {
            type: EventType.RUN_ERROR,
            message: "The run failed",
            code: "read_failed",
          },
        ]),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: "limited" }), { status: 429 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: "reload" }), { status: 409 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    renderChat();
    sendFirst();
    await screen.findByText("Estos 2 avisos encajan mejor.");

    say("con estacionamiento");

    expect((await screen.findByRole("alert")).textContent).toContain(
      "No pudimos leerlo. Inténtalo otra vez.",
    );
    expect(screen.getAllByText(/S\/\s*1,900/).length).toBeGreaterThan(0);
    expect(window.sessionStorage.getItem("encaja:adjustment:v1")).toBe(
      "con estacionamiento",
    );
    expect(
      JSON.parse(window.localStorage.getItem("encaja:needs:v1") ?? "null"),
    ).toEqual(needs);

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Hiciste muchos pedidos seguidos.",
    );
    expect(screen.getAllByText(/S\/\s*1,900/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Actualizamos encaja. Recarga la página: tu texto se conserva.",
    );
    expect(window.sessionStorage.getItem("encaja:adjustment:v1")).toBe(
      "con estacionamiento",
    );
    expect(window.sessionStorage.getItem("encaja:described:v1")).toBeNull();
  });

  it("undoes a follow-up in one tap with no request and restores previous homes", async () => {
    const stricterNeeds: Needs = {
      ...needs,
      budget: { maxMonthly: 1500, currency: "PEN", priority: "must" },
    };
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(sseResponse(selectionEvents()))
      .mockResolvedValueOnce(
        sseResponse([
          {
            type: EventType.RUN_STARTED,
            threadId: "t1",
            runId: "r2",
            protocolVersion: "1.0",
          },
          { type: EventType.STEP_STARTED, stepName: "read" },
          {
            type: EventType.STATE_SNAPSHOT,
            snapshot: {
              understood: { draft: stricterNeeds, uncovered: [], ignored: [] },
              notes: [],
            },
          },
          { type: EventType.STEP_FINISHED, stepName: "read" },
          { type: EventType.STEP_STARTED, stepName: "search" },
          {
            type: EventType.STATE_SNAPSHOT,
            snapshot: {
              understood: { draft: stricterNeeds, uncovered: [], ignored: [] },
              notes: [],
              result: {
                status: "selection",
                needs: stricterNeeds,
                homes: [sharedHome("A", 1900)],
                leftOut: nothingLeftOut,
                extractoUnavailable: false,
                rate: null,
              },
            },
          },
          { type: EventType.STEP_FINISHED, stepName: "search" },
          {
            type: EventType.RUN_FINISHED,
            threadId: "t1",
            runId: "r2",
            outcome: { type: "success" },
          },
        ]),
      );
    vi.stubGlobal("fetch", fetchMock);

    renderChat();
    sendFirst();
    await screen.findByText("Estos 2 avisos encajan mejor.");

    say("hasta 1500");

    expect(await screen.findByText(/^Ningún aviso encaja en/)).toBeDefined();
    expect(screen.getByText(/Lo que más descartó/)).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));

    await waitFor(() =>
      expect(screen.getByText("Estos 2 avisos encajan mejor.")).toBeDefined(),
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(
      JSON.parse(window.localStorage.getItem("encaja:needs:v1") ?? "null"),
    ).toEqual(needs);
  });

  it("shows saved needs with links and the message field on reload, and keeps old needs when starting over", async () => {
    window.localStorage.setItem("encaja:needs:v1", JSON.stringify(needs));
    window.sessionStorage.setItem("encaja:adjustment:v1", "sin mascotas");
    vi.stubGlobal("fetch", vi.fn());

    renderChat();

    expect(
      await screen.findByRole("region", { name: "Tu búsqueda" }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Ver mis opciones" }),
    ).toBeDefined();
    expect(
      screen.getByRole("link", { name: "Corregir" }).getAttribute("href"),
    ).toBe("/necesidades?editar=1");
    expect(screen.queryByText(/Hola/)).toBeNull();
    expect(screen.getByText("Una IA en EE. UU. leerá tu texto.")).toBeDefined();
    expect(field().value).toBe("sin mascotas");

    fireEvent.click(screen.getByRole("button", { name: "Empezar de nuevo" }));

    expect(
      screen.getByText(/^Hola\. ¿Buscas alquilar o comprar\?/),
    ).toBeDefined();
    expect(field().value).toBe("");
    expect(
      JSON.parse(window.localStorage.getItem("encaja:needs:v1") ?? "null"),
    ).toEqual(needs);
  });

  it("links to /necesidades?editar=1 when starting over from saved needs ends incomplete", async () => {
    window.localStorage.setItem("encaja:needs:v1", JSON.stringify(needs));
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        sseResponse([
          {
            type: EventType.RUN_STARTED,
            threadId: "t1",
            runId: "r1",
            protocolVersion: "1.0",
          },
          { type: EventType.STEP_STARTED, stepName: "read" },
          {
            type: EventType.STATE_SNAPSHOT,
            snapshot: {
              understood: {
                draft: { bedrooms: { min: 3, priority: "must" } },
                uncovered: [],
                ignored: [],
              },
            },
          },
          { type: EventType.STEP_FINISHED, stepName: "read" },
          { type: EventType.STEP_STARTED, stepName: "search" },
          {
            type: EventType.STATE_SNAPSHOT,
            snapshot: {
              understood: {
                draft: { bedrooms: { min: 3, priority: "must" } },
                uncovered: [],
                ignored: [],
              },
              result: {
                status: "incomplete",
                missing: ["budget", "districts"],
              },
            },
          },
          { type: EventType.STEP_FINISHED, stepName: "search" },
          {
            type: EventType.RUN_FINISHED,
            threadId: "t1",
            runId: "r1",
            outcome: { type: "success" },
          },
        ]),
      ),
    );

    renderChat();
    fireEvent.click(
      await screen.findByRole("button", { name: "Empezar de nuevo" }),
    );
    say("3 cuartos");

    expect(
      await screen.findByText("Aún nos falta tu presupuesto y el distrito."),
    ).toBeDefined();
    expect(router.push).not.toHaveBeenCalled();
    expect(
      screen
        .getByRole("link", { name: "Llenar el formulario" })
        .getAttribute("href"),
    ).toBe("/necesidades?editar=1");
    expect(
      screen
        .getByRole("link", { name: "Corregir en el formulario" })
        .getAttribute("href"),
    ).toBe("/necesidades?editar=1");
  });

  it("keeps existing homes and shows unchanged notice when a follow-up cannot be judged", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(sseResponse(selectionEvents()))
        .mockResolvedValueOnce(
          sseResponse([
            {
              type: EventType.RUN_STARTED,
              threadId: "t1",
              runId: "r2",
              protocolVersion: "1.0",
            },
            { type: EventType.STEP_STARTED, stepName: "read" },
            {
              type: EventType.STATE_SNAPSHOT,
              snapshot: {
                understood: { draft: needs, uncovered: [], ignored: [] },
                notes: [
                  "No podemos juzgar la cercanía («cerca del parque»): de cada aviso solo sabemos el distrito.",
                ],
                result: { status: "unchanged" },
              },
            },
            { type: EventType.STEP_FINISHED, stepName: "read" },
            {
              type: EventType.RUN_FINISHED,
              threadId: "t1",
              runId: "r2",
              outcome: { type: "success" },
            },
          ]),
        ),
    );

    renderChat();
    sendFirst();
    await screen.findByText("Estos 2 avisos encajan mejor.");

    say("cerca del parque");

    const notice = await screen.findByRole("status", { name: "Qué cambió" });
    expect(notice.textContent).toContain("No podemos juzgar la cercanía");
    expect(notice.textContent).not.toContain("No cambiamos nada.");
    expect(screen.getAllByText("No cambiamos nada.")).toHaveLength(1);
    expect(screen.getAllByText(/S\/\s*1,900/).length).toBeGreaterThan(0);
  });

  it("shows guidance when a follow-up leaves needs unchanged without notes", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(sseResponse(selectionEvents()))
        .mockResolvedValueOnce(
          sseResponse([
            {
              type: EventType.RUN_STARTED,
              threadId: "t1",
              runId: "r2",
              protocolVersion: "1.0",
            },
            { type: EventType.STEP_STARTED, stepName: "read" },
            {
              type: EventType.STATE_SNAPSHOT,
              snapshot: {
                understood: { draft: needs, uncovered: [], ignored: [] },
                notes: [],
                result: { status: "unchanged" },
              },
            },
            { type: EventType.STEP_FINISHED, stepName: "read" },
            {
              type: EventType.RUN_FINISHED,
              threadId: "t1",
              runId: "r2",
              outcome: { type: "success" },
            },
          ]),
        ),
    );

    renderChat();
    sendFirst();
    await screen.findByText("Estos 2 avisos encajan mejor.");

    say("hola");

    const notice = await screen.findByRole("status", { name: "Qué cambió" });
    expect(notice.textContent).toContain(
      "No entendimos qué cambiar. Prueba: «más barato» o «mínimo 70 m²».",
    );
    expect(screen.getAllByText("No cambiamos nada.")).toHaveLength(1);
    expect(screen.getAllByText(/S\/\s*1,900/).length).toBeGreaterThan(0);
  });

  it("asks one question on an unclear follow-up, keeps homes and needs, and resumes with intent change", async () => {
    const cheaperNeeds: Needs = {
      ...needs,
      budget: { maxMonthly: 2250, currency: "PEN", priority: "must" },
    };
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(sseResponse(selectionEvents()))
      .mockResolvedValueOnce(
        sseResponse([
          {
            type: EventType.RUN_STARTED,
            threadId: "t1",
            runId: "r2",
            protocolVersion: "1.0",
          },
          { type: EventType.STEP_STARTED, stepName: "read" },
          { type: EventType.STEP_FINISHED, stepName: "read" },
          {
            type: EventType.RUN_FINISHED,
            threadId: "t1",
            runId: "r2",
            outcome: {
              type: "interrupt",
              interrupts: [
                {
                  id: "int-2",
                  reason: "input_required",
                  message: "¿Cuánto menos quieres pagar?",
                },
              ],
            },
          },
        ]),
      )
      .mockResolvedValueOnce(
        sseResponse([
          {
            type: EventType.RUN_STARTED,
            threadId: "t1",
            runId: "r3",
            protocolVersion: "1.0",
          },
          { type: EventType.STEP_STARTED, stepName: "read" },
          {
            type: EventType.STATE_SNAPSHOT,
            snapshot: {
              understood: { draft: cheaperNeeds, uncovered: [], ignored: [] },
              notes: [],
            },
          },
          { type: EventType.STEP_FINISHED, stepName: "read" },
          { type: EventType.STEP_STARTED, stepName: "search" },
          {
            type: EventType.STATE_SNAPSHOT,
            snapshot: {
              understood: { draft: cheaperNeeds, uncovered: [], ignored: [] },
              notes: [],
              result: {
                status: "selection",
                needs: cheaperNeeds,
                homes: [sharedHome("A", 1900)],
                leftOut: nothingLeftOut,
                extractoUnavailable: false,
                rate: null,
              },
            },
          },
          { type: EventType.STEP_FINISHED, stepName: "search" },
          {
            type: EventType.RUN_FINISHED,
            threadId: "t1",
            runId: "r3",
            outcome: { type: "success" },
          },
        ]),
      );
    vi.stubGlobal("fetch", fetchMock);

    renderChat();
    sendFirst();
    await screen.findByText("Estos 2 avisos encajan mejor.");

    say("cámbialo");

    expect(
      await screen.findByText("¿Cuánto menos quieres pagar?"),
    ).toBeDefined();
    expect(screen.getAllByText(/S\/\s*1,900/).length).toBeGreaterThan(0);
    expect(
      JSON.parse(window.localStorage.getItem("encaja:needs:v1") ?? "null"),
    ).toEqual(needs);

    say("250 soles menos");

    expect(await screen.findByText("Solo este aviso encaja.")).toBeDefined();
    const resumeBody = JSON.parse(String(fetchMock.mock.calls[2]?.[1]?.body));
    expect(resumeBody.forwardedProps.intent).toBe("change");
    expect(resumeBody.resume).toEqual([
      {
        interruptId: "int-2",
        status: "resolved",
        payload: {
          question: "¿Cuánto menos quieres pagar?",
          answer: "250 soles menos",
        },
      },
    ]);
  });

  it("returns to the saved needs view when undoing the first follow-up after a reload", async () => {
    window.localStorage.setItem("encaja:needs:v1", JSON.stringify(needs));
    const cheaperNeeds: Needs = {
      ...needs,
      budget: { maxMonthly: 2250, currency: "PEN", priority: "must" },
    };
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      sseResponse([
        {
          type: EventType.RUN_STARTED,
          threadId: "t1",
          runId: "r1",
          protocolVersion: "1.0",
        },
        { type: EventType.STEP_STARTED, stepName: "read" },
        {
          type: EventType.STATE_SNAPSHOT,
          snapshot: {
            understood: { draft: cheaperNeeds, uncovered: [], ignored: [] },
            notes: [],
          },
        },
        { type: EventType.STEP_FINISHED, stepName: "read" },
        { type: EventType.STEP_STARTED, stepName: "search" },
        {
          type: EventType.STATE_SNAPSHOT,
          snapshot: {
            understood: { draft: cheaperNeeds, uncovered: [], ignored: [] },
            notes: [],
            result: {
              status: "selection",
              needs: cheaperNeeds,
              homes: [sharedHome("A", 1900)],
              leftOut: nothingLeftOut,
              extractoUnavailable: false,
              rate: null,
            },
          },
        },
        { type: EventType.STEP_FINISHED, stepName: "search" },
        {
          type: EventType.RUN_FINISHED,
          threadId: "t1",
          runId: "r1",
          outcome: { type: "success" },
        },
      ]),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderChat();
    say("más barato");

    expect(await screen.findByText("Solo este aviso encaja.")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));

    expect(
      await screen.findByRole("region", { name: "Tu búsqueda" }),
    ).toBeDefined();
    expect(
      JSON.parse(window.localStorage.getItem("encaja:needs:v1") ?? "null"),
    ).toEqual(needs);
  });

  it("opens a visitor's saved needs in the chat and leaves a draft alone", async () => {
    window.localStorage.setItem("encaja:needs:v1", JSON.stringify(needs));
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(sseResponse(selectionEvents()));
    vi.stubGlobal("fetch", fetchMock);

    renderChat();
    fireEvent.change(field(), { target: { value: "más ba" } });
    fireEvent.click(screen.getByRole("button", { name: "Ver mis opciones" }));

    expect(
      await screen.findByRole("heading", {
        level: 2,
        name: "Estos 2 avisos encajan mejor.",
      }),
    ).toBeDefined();
    expect(field().value).toBe("más ba");
    expect(screen.queryByText(/Hola/)).toBeNull();
    expect(screen.queryByText("encaja")).toBeNull();
    expect(screen.queryByText("Tú:")).toBeNull();
    expect(router.push).not.toHaveBeenCalled();
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.forwardedProps.intent).toBe("show");
    expect(body.state).toEqual({ needs });
    expect(body.messages).toEqual([]);
  });

  it("shows Modo compra activo before the AI notice and toggles Cómo los ordenamos inline", async () => {
    window.localStorage.setItem("encaja:needs:v1", JSON.stringify(needs));
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(sseResponse(selectionEvents())),
    );

    renderChat();
    fireEvent.click(screen.getByRole("radio", { name: "Comprar" }));
    expect(
      screen.getByText("Modo compra activo. Una IA en EE. UU. leerá tu texto."),
    ).toBeDefined();
    expect(screen.queryByText("Por defecto: alquileres")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Ver mis opciones" }));
    const orderButton = await screen.findByRole("button", {
      name: "Cómo los ordenamos",
    });
    expect(orderButton.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(orderButton);
    expect(orderButton.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(orderExplanation).hidden).toBe(false);
    fireEvent.click(orderButton);
    expect(orderButton.getAttribute("aria-expanded")).toBe("false");
  });

  it("keeps one message field through a run and blocks it only meanwhile", async () => {
    let respond: (response: Response) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((resolve) => (respond = resolve))),
    );

    renderChat();
    const before = field();
    expect(before.disabled).toBe(false);
    sendFirst();
    expect(field()).toBe(before);
    expect(before.disabled).toBe(true);
    expect(before.value).toBe("");

    await act(async () => respond(sseResponse(selectionEvents())));
    expect(
      await screen.findByText("Estos 2 avisos encajan mejor."),
    ).toBeDefined();
    expect(field()).toBe(before);
    expect(before.disabled).toBe(false);
  });

  it("gives focus back once the answer arrives, unless the visitor moved it", async () => {
    let respond: (response: Response) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((resolve) => (respond = resolve))),
    );

    renderChat();
    field().focus();
    sendFirst();
    field().blur();
    expect(document.activeElement).toBe(document.body);
    await act(async () => respond(sseResponse(selectionEvents())));
    await screen.findByText("Estos 2 avisos encajan mejor.");
    expect(document.activeElement).toBe(field());

    say("más barato");
    const restart = screen.getByRole("button", { name: "Empezar de nuevo" });
    restart.focus();
    await act(async () => respond(sseResponse(failedRun())));
    await screen.findByRole("alert");
    expect(document.activeElement).toBe(restart);
  });

  describe("text not sent yet", () => {
    const write = (value: string) =>
      fireEvent.change(field(), { target: { value } });

    function comeBack({ unmount }: ReturnType<typeof renderChat>) {
      unmount();
      return renderChat();
    }

    it.each([
      { from: "an empty chat", saved: undefined },
      { from: "saved needs", saved: needs },
    ])("is there on return to $from, until emptied", ({ saved }) => {
      if (saved)
        window.localStorage.setItem("encaja:needs:v1", JSON.stringify(saved));
      vi.stubGlobal("fetch", vi.fn());

      const first = renderChat();
      write("con balcón");
      const second = comeBack(first);
      expect(field().value).toBe("con balcón");

      write("");
      comeBack(second);
      expect(field().value).toBe("");
    });

    it("replaces a failed message, on return and in the form", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => sseResponse(failedRun())),
      );

      const chat = renderChat();
      sendFirst();
      await screen.findByRole("alert");
      write("2 cuartos en Lince");
      fireEvent.click(
        screen.getByRole("link", { name: "Llenar el formulario" }),
      );
      expect(kept("encaja:described:v1")).toEqual({
        text: "2 cuartos en Lince",
      });

      comeBack(chat);
      expect(field().value).toBe("2 cuartos en Lince");
    });

    it("doesn't replace the message when it answers a question", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => sseResponse(questionRun())),
      );

      const chat = renderChat();
      sendFirst();
      await screen.findByText("¿Cuánto puedes pagar al mes, como máximo?");
      write("2500 soles");

      comeBack(chat);
      expect(field().value).toBe(text);
    });

    it("doesn't come back once a new description is answered", async () => {
      window.localStorage.setItem("encaja:needs:v1", JSON.stringify(needs));
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => sseResponse(selectionEvents())),
      );

      const chat = renderChat();
      fireEvent.click(screen.getByRole("button", { name: "Empezar de nuevo" }));
      sendFirst();
      await screen.findByText("Estos 2 avisos encajan mejor.");

      comeBack(chat);
      expect(field().value).toBe("");
    });

    it("is gone after starting over", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => sseResponse(failedRun())),
      );

      const chat = renderChat();
      sendFirst();
      await screen.findByRole("alert");
      fireEvent.click(screen.getByRole("button", { name: "Empezar de nuevo" }));

      comeBack(chat);
      expect(field().value).toBe("");
    });
  });

  it("returns a failed message to the field, and sending it again is a retry", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(sseResponse(failedRun()))
      .mockResolvedValueOnce(sseResponse(selectionEvents()));
    vi.stubGlobal("fetch", fetchMock);

    renderChat();
    sendFirst();
    await screen.findByRole("alert");
    expect(field().value).toBe(text);

    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(
      await screen.findByText("Estos 2 avisos encajan mejor."),
    ).toBeDefined();
    expect(field().value).toBe("");
    expect(screen.getAllByText(text)).toHaveLength(1);
  });

  it("sends a failed message again when pressed as soon as the error shows", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(sseResponse(failedRun()))
      .mockResolvedValueOnce(sseResponse(selectionEvents()));
    vi.stubGlobal("fetch", fetchMock);
    renderChat();
    const pressed = new Promise<void>((resolve) => {
      const observer = new MutationObserver(() => {
        if (!screen.queryByRole("alert")) return;
        observer.disconnect();
        screen.getByRole("button", { name: "Enviar" }).click();
        resolve();
      });
      observer.observe(document.body, { childList: true, subtree: true });
    });

    sendFirst();
    await pressed;

    expect(
      await screen.findByText("Estos 2 avisos encajan mejor."),
    ).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("replaces a failed description with the new message", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(sseResponse(failedRun()))
      .mockResolvedValueOnce(sseResponse(selectionEvents()));
    vi.stubGlobal("fetch", fetchMock);

    renderChat();
    sendFirst();
    await screen.findByRole("alert");
    say("2 cuartos en Lince");

    expect(
      await screen.findByText("Estos 2 avisos encajan mejor."),
    ).toBeDefined();
    expect(screen.queryByText(text)).toBeNull();
    const body = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(body.forwardedProps.intent).toBe("describe");
    expect(body.messages).toEqual([
      { role: "user", content: "2 cuartos en Lince" },
    ]);
    expect(kept("encaja:described:v1")).toBeNull();
  });

  it("tells the visitor's messages from encaja's for a screen reader", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => sseResponse(selectionEvents())),
    );

    renderChat();
    expect(screen.getByText("encaja")).toBeDefined();
    sendFirst();
    await screen.findByText("Estos 2 avisos encajan mejor.");

    expect(screen.getByText(text).textContent).toBe(`Tú: ${text}`);
    expect(
      screen.getByText("Estos 2 avisos encajan mejor.").textContent,
    ).not.toContain("Tú:");
  });

  it("brings the message to the top once its homes arrive", async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    onTestFinished(() => {
      Reflect.deleteProperty(Element.prototype, "scrollIntoView");
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => sseResponse(selectionEvents())),
    );

    renderChat();
    sendFirst();
    await screen.findByText("Estos 2 avisos encajan mejor.");

    expect(scroll.mock.calls.map(([options]) => options.block)).toEqual([
      "nearest",
      "start",
    ]);
  });

  it("shows few-rooms alternatives and sends the suggestion through the change path", async () => {
    const roomNeeds = {
      budget: { maxMonthly: 1200, currency: "PEN", priority: "must" },
      districts: { slugs: ["san-isidro"], priority: "must" },
      homeKind: "room",
    };
    const oneRoom = {
      ...sharedHome("R1", 950),
      facts: {
        ...sharedHome("R1", 950).facts,
        homeKind: "private_room",
        district: "San Isidro",
        bedrooms: null,
      },
    };
    const fetchMock = vi.fn<typeof fetch>(async () =>
      sseResponse(
        selectionEvents({
          needs: roomNeeds,
          homes: [oneRoom],
          alternatives: {
            wholeHomes: 0,
            wholeHomesFrom: 1900,
            districts: [{ slug: "lince", homes: 4 }],
          },
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <StartNeeds
        districts={[...districts, { slug: "san-isidro", name: "San Isidro" }]}
        explain={vi.fn(async () => [])}
        maxTextLength={600}
      />,
    );
    say("quiero encontrar un depa de roomates en san isidro");

    expect(
      await screen.findByText("Solo encontramos 1 habitación en San Isidro."),
    ).toBeDefined();
    expect(screen.getByText("Para ver más")).toBeDefined();
    expect(screen.getByText("4 avisos hasta S/ 1,200")).toBeDefined();
    expect(screen.getByText("Desde S/ 1,900: pasan tu máximo")).toBeDefined();

    fireEvent.click(
      screen.getByRole("button", { name: "Habitaciones en Lince" }),
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const sent = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(sent.forwardedProps.intent).toBe("change");
    expect(sent.messages[0].content).toBe("Busca también en Lince");
  });

  it("shows no-rooms alternatives with También puedes ver", async () => {
    const roomNeeds = {
      budget: { maxMonthly: 1200, currency: "PEN", priority: "must" },
      districts: { slugs: ["san-isidro"], priority: "must" },
      homeKind: "room",
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        sseResponse(
          selectionEvents({
            needs: roomNeeds,
            homes: [],
            alternatives: {
              wholeHomes: 2,
              districts: [{ slug: "lince", homes: 4 }],
            },
          }),
        ),
      ),
    );

    render(
      <StartNeeds
        districts={[...districts, { slug: "san-isidro", name: "San Isidro" }]}
        explain={vi.fn(async () => [])}
        maxTextLength={600}
      />,
    );
    say("quiero encontrar un depa de roomates en san isidro");

    expect(
      await screen.findByText("No encontramos habitaciones en San Isidro."),
    ).toBeDefined();
    expect(screen.getByText("También puedes ver")).toBeDefined();
    expect(screen.getByText("Habitaciones en Lince")).toBeDefined();
    expect(screen.getByText("Depas enteros en San Isidro")).toBeDefined();
    expect(screen.getByText("2 avisos hasta S/ 1,200")).toBeDefined();
  });
});

describe("the operation toggle on /", () => {
  it("starts on renting and switches to buying", () => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    renderChat();
    const buy = screen.getByRole<HTMLInputElement>("radio", {
      name: "Comprar",
    });

    expect(buy.checked).toBe(false);
    fireEvent.click(buy);
    expect(buy.checked).toBe(true);
  });
});

describe("phone shortcuts on /", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {})),
    );
  });

  const account = {
    mark: "account-mark",
    needs: { status: "empty" as const },
    credits: {
      balance: 3,
      priceFrom: 9,
      freeRefinements: 0,
      refinementsPerCredit: 3,
    },
    paid: false,
    visits: {},
    saveVisit: async () => {},
  };

  it("hides shortcuts when signed out", () => {
    render(
      <StartNeeds
        alerts
        districts={districts}
        explain={async () => []}
        maxTextLength={600}
      />,
    );

    expect(
      screen.queryByRole("navigation", { name: "Accesos rápidos" }),
    ).toBeNull();
  });

  it("shows shortcuts when signed in before the first message, with Alertas only when alerts are on", () => {
    const view = render(
      <StartNeeds
        account={account}
        alerts={false}
        districts={districts}
        explain={async () => []}
        maxTextLength={600}
      />,
    );

    expect(
      screen.getByRole("navigation", { name: "Accesos rápidos" }),
    ).toBeDefined();
    expect(screen.getByRole("link", { name: "Opciones" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Avisos" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Comparar" })).toBeDefined();
    expect(screen.queryByRole("link", { name: "Alertas" })).toBeNull();
    view.unmount();

    render(
      <StartNeeds
        account={account}
        alerts
        districts={districts}
        explain={async () => []}
        maxTextLength={600}
      />,
    );
    expect(screen.getByRole("link", { name: "Alertas" })).toBeDefined();
  });

  it("hides shortcuts after the first message", async () => {
    render(
      <StartNeeds
        account={account}
        alerts
        districts={districts}
        explain={async () => []}
        maxTextLength={600}
      />,
    );

    expect(
      screen.getByRole("navigation", { name: "Accesos rápidos" }),
    ).toBeDefined();
    sendFirst();

    await waitFor(() =>
      expect(
        screen.queryByRole("navigation", { name: "Accesos rápidos" }),
      ).toBeNull(),
    );
  });
});
