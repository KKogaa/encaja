import { EventType } from "@ag-ui/core";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Needs } from "@/modules/needs/schema";
import { StartNeeds } from "@/modules/needs/start-needs";
import {
  nothingLeftOut,
  rankListings,
} from "@/modules/shortlist/rank-listings";
import type { ChatCredits, ChatState } from "./contract";
import { encodeEvent, type ChatEvent } from "./events";

const router = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const districts = [{ slug: "lince", name: "Lince" }];

const needs: Needs = {
  budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};

const cheaper: Needs = {
  ...needs,
  budget: { maxMonthly: 2000, currency: "PEN", priority: "must" },
};

const newcomer: ChatCredits = {
  balance: 3,
  priceFrom: 9,
  freeRefinements: 0,
  refinementsPerCredit: 3,
};

const text = "un depa en Lince hasta 2500";

function shortlistOf(wanted: Needs, rents: number[]) {
  return rankListings(
    {
      needs: wanted,
      listings: rents.map((rent, index) => ({
        id: `test-agency/${index}`,
        facts: {
          ...nothingStated,
          rent: { amount: rent, currency: "PEN" as const },
          maintenance: "included" as const,
          district: "Lince",
        },
        source: { url: null },
        sharedBy: "Inmobiliaria Ejemplo",
      })),
      districts,
      rate: null,
    },
    nothingLeftOut,
    20,
  );
}

const started: ChatEvent = {
  type: EventType.RUN_STARTED,
  threadId: "t1",
  runId: "r1",
  protocolVersion: "1.0",
};

function respond(events: ChatEvent[]): Response {
  return new Response(events.map(encodeEvent).join(""), {
    headers: { "Content-Type": "text/event-stream; charset=utf-8" },
  });
}

function answerWith(
  result: ChatState["result"],
  credits: ChatCredits,
  draft: Needs = needs,
): Response {
  return respond([
    started,
    {
      type: EventType.STATE_SNAPSHOT,
      snapshot: {
        understood: { draft, uncovered: [], ignored: [] },
        notes: [],
        result,
        credits,
      },
    },
    {
      type: EventType.RUN_FINISHED,
      threadId: "t1",
      runId: "r1",
      outcome: { type: "success" },
    },
  ]);
}

function homes(
  wanted: Needs,
  credits: ChatCredits,
  charge?: "credit" | "refinement",
): Response {
  return answerWith(
    {
      status: "shortlist",
      needs: wanted,
      shortlist: shortlistOf(wanted, [1500, 1900]),
      ...(charge && { charge }),
    },
    credits,
    wanted,
  );
}

const restored = (credits: ChatCredits) =>
  respond([
    started,
    { type: EventType.STATE_SNAPSHOT, snapshot: { credits } },
    {
      type: EventType.RUN_FINISHED,
      threadId: "t1",
      runId: "r1",
      outcome: { type: "success" },
    },
  ]);

const cutAfterStarting = () => respond([started]);

const fetchMock = vi.fn<typeof fetch>();

const sent = (call: number) =>
  JSON.parse(String(fetchMock.mock.calls[call]?.[1]?.body));

function open({
  saved,
  credits = newcomer,
  paid = false,
  saveVisit = vi.fn(async () => {}),
  mark = "account-mark",
}: {
  saved?: Needs;
  credits?: ChatCredits;
  paid?: boolean;
  saveVisit?: () => Promise<void>;
  mark?: string;
} = {}) {
  return render(
    <StartNeeds
      account={{
        mark,
        needs: saved ? { status: "saved", needs: saved } : { status: "empty" },
        credits,
        paid,
        visits: {},
        saveVisit,
        signIn: <button type="button">Ingresar</button>,
      }}
      districts={districts}
      explain={async () => []}
      maxTextLength={600}
    />,
  );
}

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function field() {
  return screen.getByRole<HTMLInputElement>("textbox", { name: "Mensaje" });
}

function say(message: string) {
  fireEvent.change(field(), { target: { value: message } });
  click("Enviar");
}

function describeNeeds() {
  say(text);
}

async function adjust(message = "más barato") {
  await waitFor(() => expect(field().disabled).toBe(false));
  say(message);
}

describe("Chat on / with an account", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    router.push.mockReset();
    router.refresh.mockReset();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("offers the rest of a paid list and says it takes no credit", async () => {
    const rents = Array.from({ length: 7 }, (_, n) => 1500 + n);
    fetchMock.mockResolvedValue(
      answerWith(
        {
          status: "shortlist",
          needs,
          shortlist: shortlistOf(needs, rents),
          charge: "credit",
        },
        newcomer,
      ),
    );
    open();
    describeNeeds();

    expect(
      await screen.findByText(
        "Estos 5 avisos encajan mejor. Usaste 1 crédito.",
      ),
    ).toBeDefined();
    expect(screen.getByText("No usa créditos.")).toBeDefined();
    click("Ver 2 más");

    expect(screen.queryByRole("button", { name: "Ver 2 más" })).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      3,
      "Una lista cuesta 1 crédito e incluye 3 ajustes. Te quedan 3 créditos. Si nada encaja, no pagas.",
      "La lista nueva cuesta 1 crédito e incluye 3 ajustes. Te quedan 3 créditos. Si nada encaja, no pagas.",
    ],
    [
      1,
      "Una lista cuesta 1 crédito e incluye 1 ajuste. Te quedan 3 créditos. Si nada encaja, no pagas.",
      "La lista nueva cuesta 1 crédito e incluye 1 ajuste. Te quedan 3 créditos. Si nada encaja, no pagas.",
    ],
    [
      0,
      "Una lista cuesta 1 crédito. Te quedan 3 créditos. Si nada encaja, no pagas.",
      "La lista nueva cuesta 1 crédito. Te quedan 3 créditos. Si nada encaja, no pagas.",
    ],
  ])(
    "says the cost before a first list and a follow-up with %i included changes",
    (refinementsPerCredit, first, followUp) => {
      const credits = { ...newcomer, refinementsPerCredit };
      const view = open({ credits });
      expect(screen.getByText(first)).toBeDefined();
      expect(screen.queryByText(followUp)).toBeNull();
      view.unmount();

      open({ saved: needs, credits });
      expect(
        screen.getByText(`${followUp} Una IA en EE. UU. leerá tu texto.`),
      ).toBeDefined();
      expect(
        screen.getByRole("button", { name: "Ver mis opciones (1 crédito)" }),
      ).toBeDefined();
    },
  );

  it("says what was charged and how many free changes are left, saving nothing in the browser", async () => {
    fetchMock.mockResolvedValueOnce(
      homes(needs, { ...newcomer, balance: 2, freeRefinements: 3 }, "credit"),
    );
    open();
    describeNeeds();

    expect(
      await screen.findByText(
        "Estos 2 avisos encajan mejor. Usaste 1 crédito.",
      ),
    ).toBeDefined();
    expect(screen.getByText("Te quedan 3 ajustes gratis.")).toBeDefined();
    expect(sent(0).forwardedProps).toMatchObject({
      account: "account-mark",
      pay: true,
    });
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it("uses an included change without saying a cost", async () => {
    fetchMock.mockResolvedValueOnce(
      homes(cheaper, { ...newcomer, freeRefinements: 1 }, "refinement"),
    );
    open({ saved: needs, credits: { ...newcomer, freeRefinements: 2 } });
    expect(
      screen.getByText("2 ajustes gratis. Una IA en EE. UU. leerá tu texto."),
    ).toBeDefined();
    await adjust();

    expect(
      await screen.findByText("Estos 2 avisos encajan mejor."),
    ).toBeDefined();
    expect(
      screen.getByText("1 ajuste gratis. Una IA en EE. UU. leerá tu texto."),
    ).toBeDefined();
    expect(sent(0).forwardedProps.pay).toBe(false);
  });

  it("shows the current cost when the free change is gone, and charges only after the person decides", async () => {
    fetchMock
      .mockResolvedValueOnce(
        answerWith(
          { status: "refused", needs: cheaper, reason: "needs_credit" },
          newcomer,
          cheaper,
        ),
      )
      .mockResolvedValueOnce(
        homes(
          cheaper,
          { ...newcomer, balance: 2, freeRefinements: 3 },
          "credit",
        ),
      );
    open({ saved: needs, credits: { ...newcomer, freeRefinements: 1 } });
    await adjust();

    await waitFor(() => {
      expect(screen.getByText("Hay avisos que encajan.")).toBeDefined();
      click("Ver mis opciones (1 crédito)");
    });
    expect(sent(0).forwardedProps.pay).toBe(false);

    expect(
      await screen.findByText(
        "Estos 2 avisos encajan mejor. Usaste 1 crédito.",
      ),
    ).toBeDefined();
    expect(sent(1)).toMatchObject({
      messages: [],
      forwardedProps: { intent: "show", pay: true },
    });
  });

  it("offers credits instead of homes when the balance is empty", async () => {
    const empty = { ...newcomer, balance: 0 };
    fetchMock.mockResolvedValueOnce(
      answerWith({ status: "refused", needs, reason: "no_credits" }, empty),
    );
    open({ credits: empty });

    expect(
      screen.getByText(
        "No tienes créditos para ver otra lista. Cuesta 1 crédito e incluye 3 ajustes.",
      ),
    ).toBeDefined();
    expect(
      screen
        .getByRole("link", { name: "Comprar créditos" })
        .getAttribute("href"),
    ).toContain("/creditos");
    describeNeeds();

    expect(
      await screen.findByText("Te falta 1 crédito para verlos."),
    ).toBeDefined();
    expect(
      screen.getByRole("link", { name: "Comprar créditos" }),
    ).toBeDefined();
    expect(screen.queryByRole("heading", { name: "Lince" })).toBeNull();
  });

  it("asks to wait when another request is in progress", async () => {
    fetchMock.mockResolvedValueOnce(
      answerWith({ status: "refused", needs, reason: "busy" }, newcomer),
    );
    open();
    describeNeeds();

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Tienes otro pedido en curso. Inténtalo en un momento.",
    );
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeDefined();
  });

  it("retries a cut answer with the needs it started from, so it is not charged twice", async () => {
    fetchMock
      .mockResolvedValueOnce(cutAfterStarting())
      .mockResolvedValueOnce(
        homes(cheaper, { ...newcomer, balance: 2, freeRefinements: 3 }),
      );
    open({ saved: needs });
    await adjust();

    expect((await screen.findByRole("alert")).textContent).toBe(
      "No se pudo. Inténtalo otra vez: no pagarás dos veces.",
    );
    expect(router.refresh).toHaveBeenCalledTimes(1);
    click("Reintentar");

    expect(
      await screen.findByText("Estos 2 avisos encajan mejor."),
    ).toBeDefined();
    expect(sent(0).forwardedProps.retry).toBe(false);
    expect(sent(1)).toMatchObject({
      state: { needs },
      forwardedProps: { intent: "change", pay: true, retry: true },
    });
  });

  it("asks to sign in again when the session ended, keeping the text", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }));
    open();
    describeNeeds();

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Tu sesión terminó. Vuelve a ingresar.",
    );
    expect(screen.getByRole("button", { name: "Ingresar" })).toBeDefined();
    expect(screen.getByText(text)).toBeDefined();
    expect(field().value).toBe(text);
    expect(
      window.sessionStorage.getItem("encaja:described:v1:account-mark"),
    ).toContain(text);
  });

  it("asks to reload when the session belongs to another account", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 409 }));
    open();
    describeNeeds();

    expect(
      await screen.findByRole("button", { name: "Recargar" }),
    ).toBeDefined();
    expect(sent(0).forwardedProps).toMatchObject({ account: "account-mark" });
  });

  it("doesn't show what another account wrote in this tab", async () => {
    window.sessionStorage.setItem(
      "encaja:described:v1",
      JSON.stringify({ text: "un depa en Miraflores" }),
    );
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }));
    const first = open();
    describeNeeds();
    await screen.findByRole("alert");
    first.unmount();

    const other = open({ mark: "other-mark" });
    expect(screen.getByRole("textbox")).toHaveProperty("value", "");
    other.unmount();

    open();
    expect(screen.getByRole("textbox")).toHaveProperty("value", text);
  });

  it("shows the account's saved needs, which starting over keeps until new ones are understood", async () => {
    open({ saved: needs });
    expect(screen.getByRole("region", { name: "Tu búsqueda" })).toBeDefined();
    expect(screen.queryByText(/Hola/)).toBeNull();
    click("Empezar de nuevo");

    expect(screen.queryByRole("region", { name: "Tu búsqueda" })).toBeNull();
    expect(
      screen.getByText(/^Hola\. ¿Buscas alquilar o comprar\?/),
    ).toBeDefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("opens homes already paid for on arrival, without a cost", async () => {
    fetchMock.mockResolvedValueOnce(homes(needs, newcomer));
    open({ saved: needs, paid: true });

    expect(
      await screen.findByText("Estos 2 avisos encajan mejor."),
    ).toBeDefined();
    expect(sent(0)).toMatchObject({
      messages: [],
      forwardedProps: { intent: "show", account: "account-mark", pay: false },
    });
    expect(
      screen.getByRole("button", { name: "Empezar de nuevo" }),
    ).toBeDefined();
  });

  it("shows needs changed in another tab with their cost, and pays only after the person decides", async () => {
    fetchMock
      .mockResolvedValueOnce(
        answerWith(
          { status: "refused", needs: cheaper, reason: "needs_credit" },
          newcomer,
          cheaper,
        ),
      )
      .mockResolvedValueOnce(homes(cheaper, newcomer, "credit"));
    open({ saved: needs, paid: true });

    const decide = await screen.findByRole("button", {
      name: "Ver mis opciones (1 crédito)",
    });
    expect(screen.getByText(/2,000/)).toBeDefined();
    expect(screen.queryByText(/2,500/)).toBeNull();
    fireEvent.click(decide);

    expect(
      await screen.findByText(
        "Estos 2 avisos encajan mejor. Usaste 1 crédito.",
      ),
    ).toBeDefined();
    expect(sent(1)).toMatchObject({
      state: { needs: cheaper },
      forwardedProps: { intent: "show", pay: true },
    });
  });

  it("restores the account's needs when a change is undone", async () => {
    const free = { ...newcomer, freeRefinements: 3 };
    fetchMock
      .mockResolvedValueOnce(homes(needs, free))
      .mockResolvedValueOnce(homes(cheaper, { ...free, freeRefinements: 2 }))
      .mockResolvedValueOnce(restored({ ...free, freeRefinements: 2 }));
    open({ saved: needs, paid: true, credits: free });
    await adjust();
    fireEvent.click(await screen.findByRole("button", { name: "Deshacer" }));

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Deshacer" })).toBeNull(),
    );
    expect(sent(2)).toMatchObject({
      messages: [],
      state: { needs },
      forwardedProps: { intent: "restore", account: "account-mark" },
    });
    expect(window.localStorage.length).toBe(0);
    expect(
      within(
        screen.getByRole("region", { name: "Búsqueda de opciones" }),
      ).getByText("Estos 2 avisos encajan mejor."),
    ).toBeDefined();
  });

  it("keeps the change when it cannot be undone", async () => {
    fetchMock
      .mockResolvedValueOnce(homes(cheaper, newcomer, "credit"))
      .mockResolvedValueOnce(cutAfterStarting());
    open({ saved: needs });
    await adjust();
    fireEvent.click(await screen.findByRole("button", { name: "Deshacer" }));

    expect(
      await screen.findByText("No pudimos deshacer el cambio."),
    ).toBeDefined();
  });

  it("shows needs kept only in the browser with a link to save them", () => {
    window.localStorage.setItem("encaja:needs:v1", JSON.stringify(needs));
    open();

    expect(
      screen
        .getByRole("link", { name: "Ver mis opciones" })
        .getAttribute("href"),
    ).toBe("/necesidades");
    expect(screen.getByRole("region", { name: "Tu búsqueda" })).toBeDefined();
    expect(field().placeholder).toBe("Ej.: 2 cuartos en Lince, S/ 2500");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("opens the account's saved needs in the chat at the price on the button", async () => {
    fetchMock.mockResolvedValueOnce(homes(needs, newcomer, "credit"));
    open({ saved: needs });
    expect(fetchMock).not.toHaveBeenCalled();
    click("Ver mis opciones (1 crédito)");

    expect(
      await screen.findByText(
        "Estos 2 avisos encajan mejor. Usaste 1 crédito.",
      ),
    ).toBeDefined();
    expect(sent(0)).toMatchObject({
      messages: [],
      state: { needs },
      forwardedProps: { intent: "show", pay: true },
    });
  });

  it("sends a cut message again as a retry, so it is not charged twice", async () => {
    fetchMock
      .mockResolvedValueOnce(cutAfterStarting())
      .mockResolvedValueOnce(homes(cheaper, newcomer));
    open({ saved: needs });
    await adjust();
    await screen.findByRole("alert");
    expect(field().value).toBe("más barato");
    click("Enviar");

    expect(
      await screen.findByText("Estos 2 avisos encajan mejor."),
    ).toBeDefined();
    expect(sent(1)).toMatchObject({
      state: { needs },
      forwardedProps: { intent: "change", retry: true },
    });
  });
});
