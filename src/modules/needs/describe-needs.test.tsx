import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Read } from "./describe-needs";
import type { Needs } from "./schema";
import { NeedsForm } from "./needs-form";
import { StartNeeds } from "./start-needs";
import type { StoredNeeds } from "./storage";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  unstable_isUnrecognizedActionError: (error: unknown) =>
    error instanceof Error && error.name === "UnrecognizedActionError",
}));

const text = "2 cuartos en Lince, máximo 2500, ojalá con balcón";

function start(account?: StoredNeeds) {
  return render(
    <StartNeeds
      account={account}
      districts={[{ slug: "lince", name: "Lince" }]}
      explain={async () => []}
      reader={{ read, maxTextLength: 600 }}
    />,
  );
}

function open() {
  const view = start({ status: "empty" });
  type("Cuéntalo con tus palabras", text);
  click("Continuar");
  return view;
}

async function arrive(view: ReturnType<typeof start>) {
  await waitFor(() => expect(router.push).toHaveBeenCalledWith("/necesidades"));
  view.unmount();
  return render(<NeedsForm />);
}

const link = (name: string) =>
  screen.getByRole("link", { name }).getAttribute("href");

const needs: Needs = {
  budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function listed(priority: string) {
  return within(screen.getByRole("list", { name: priority }))
    .getAllByRole("listitem")
    .map((item) => item.textContent);
}

const read = vi.fn<Read>();

describe("describing needs in one's own words", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    read.mockReset();
    window.localStorage.clear();
    window.sessionStorage.clear();
    router.push.mockReset();
    router.replace.mockReset();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ districts: [{ slug: "lince", name: "Lince" }] }),
      ),
    );
  });

  it("fills the form, which can be edited before saving", async () => {
    read.mockResolvedValue({
      status: "read",
      draft: {
        budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
        districts: { slugs: ["lince"], priority: "must" },
        bedrooms: { min: 2, priority: "must" },
        balcony: { priority: "nice" },
      },
      uncovered: ["Barranco"],
      ignored: [],
    });
    const page = await arrive(open());
    await screen.findByLabelText("Lince");

    page.unmount();
    render(<NeedsForm />);
    await screen.findByLabelText("Lince");
    expect(window.localStorage.length).toBe(0);
    expect(screen.getByText(text)).toBeDefined();
    expect(screen.getByText("Aún no cubrimos: Barranco.")).toBeDefined();
    type("Presupuesto máximo", "2600");
    click("Guardar");

    expect(listed("Obligatorio")).toEqual([
      "Hasta S/ 2,600 al mes",
      "Lince",
      "Dormitorios: 2 o más",
    ]);
    expect(listed("Deseable")).toEqual(["Balcón"]);
    expect(screen.queryByText(text)).toBeNull();
    expect(window.sessionStorage.length).toBe(0);
  });

  it("asks the clarifying question and sends the answer", async () => {
    read
      .mockResolvedValueOnce({
        status: "question",
        question: "¿Qué precio?",
        partial: { status: "read", draft: {}, uncovered: [], ignored: [] },
      })
      .mockResolvedValueOnce({ status: "failed" });
    open();

    await screen.findByLabelText("¿Qué precio?");
    expect(screen.getByRole("alert").textContent).toBe("¿Qué precio?");
    type("¿Qué precio?", "2500");
    click("Continuar");
    await screen.findByRole("alert");

    expect(read).toHaveBeenLastCalledWith({
      text,
      followUp: { question: "¿Qué precio?", answer: "2500" },
    });
  });

  it("asks to reload and keeps the text after an unrecognized server action", async () => {
    const stale = new Error("missing action");
    stale.name = "UnrecognizedActionError";
    read.mockRejectedValueOnce(stale);
    open();

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Actualizamos encaja. Recarga la página: tu texto se conserva.",
    );
    expect(screen.getByRole("button", { name: "Recargar" })).toBeDefined();
    expect(
      JSON.parse(window.sessionStorage.getItem("encaja:described:v1") ?? ""),
    ).toEqual({
      text,
    });
  });

  it("ignores a reading that arrives after the renter left", async () => {
    let answer: (reading: Awaited<ReturnType<Read>>) => void = () => {};
    read.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const view = open();

    click("Llenar el formulario");
    await act(async () =>
      answer({ status: "read", draft: needs, uncovered: [], ignored: [] }),
    );
    await arrive(view);

    expect(router.push).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Revisa y guarda.")).toBeNull();
    expect(screen.getByLabelText("Presupuesto máximo")).toHaveProperty(
      "value",
      "",
    );
  });

  it.each([
    ["cannot read it", async () => ({ status: "failed" as const })],
    ["cannot be reached", () => Promise.reject(new Error("offline"))],
  ])("keeps the text and offers the form when it %s", async (_, answer) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    read.mockImplementation(answer);
    const view = open();

    await screen.findByRole("alert");
    expect(screen.getByRole("textbox")).toHaveProperty("value", text);
    click("Llenar el formulario");
    await arrive(view);

    expect(await screen.findByLabelText("Lince")).toBeDefined();
    expect(screen.getByText(text)).toBeDefined();
  });

  it("keeps the text in the box when the renter goes back", async () => {
    read.mockResolvedValue({
      status: "read",
      draft: needs,
      uncovered: [],
      ignored: [],
    });
    const page = await arrive(open());
    page.unmount();

    start({ status: "empty" });

    expect(screen.getByRole("textbox")).toHaveProperty("value", text);
  });

  it("never replaces saved needs with a kept reading", async () => {
    window.localStorage.setItem("encaja:needs:v1", JSON.stringify(needs));
    window.sessionStorage.setItem(
      "encaja:described:v1",
      JSON.stringify({
        text,
        reading: {
          status: "read",
          draft: { bedrooms: { min: 3, priority: "must" } },
          uncovered: [],
          ignored: [],
        },
      }),
    );

    render(<NeedsForm />);
    await screen.findByText("Lince");

    expect(listed("Obligatorio")).toEqual(["Hasta S/ 2,500 al mes", "Lince"]);
    expect(screen.queryByText(text)).toBeNull();
  });

  it("links the form to the first page when nothing was described", async () => {
    render(<NeedsForm />);
    await screen.findByLabelText("Lince");

    expect(link("Descríbelo con tus palabras")).toBe("/");
    expect(screen.queryByRole("button", { name: "Continuar" })).toBeNull();
  });
});

describe("the first page with saved needs", () => {
  beforeEach(() => {
    window.localStorage.clear();
    router.replace.mockReset();
  });

  const saveInBrowser = (value: string) =>
    window.localStorage.setItem("encaja:needs:v1", value);

  it("offers the options and a follow-up box to a visitor", () => {
    saveInBrowser(JSON.stringify(needs));

    start();

    expect(link("Ver mis opciones")).toBe("/opciones");
    expect(link("Cambiar lo que necesito")).toBe("/necesidades");
    expect(link("Cuánto cuesta")).toBe("/creditos");
    expect(screen.getByRole("textbox")).toBeDefined();
  });

  it.each([
    ["the account", { status: "saved", needs }, null, "/opciones"],
    [
      "this browser but not yet the account",
      { status: "empty" },
      JSON.stringify(needs),
      "/necesidades",
    ],
  ] as const)("offers the options for needs in %s", (_, account, kept, to) => {
    if (kept) saveInBrowser(kept);

    start(account);

    expect(link("Ver mis opciones")).toBe(to);
    expect(link("Cambiar lo que necesito")).toBe("/necesidades");
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("never sends the box from the server", () => {
    const html = renderToString(
      <StartNeeds
        districts={[{ slug: "lince", name: "Lince" }]}
        explain={async () => []}
        reader={{ read, maxTextLength: 600 }}
      />,
    );

    expect(html).toContain("Cargando…");
    expect(html).not.toContain("<textarea");
  });

  it("goes to the form for needs that cannot be read, keeping them", async () => {
    saveInBrowser("{");

    const view = start();

    expect(router.replace).toHaveBeenCalledWith("/necesidades");
    expect(screen.queryByRole("textbox")).toBeNull();
    view.unmount();
    render(
      <NeedsForm
        account={{
          stored: { status: "empty" },
          credits: {
            balance: 0,
            freeRefinements: 0,
            refinementsPerCredit: 3,
            paid: [],
          },
          save: vi.fn(),
        }}
      />,
    );
    expect(screen.getByRole("alert").textContent).toBe(
      "No pudimos leer lo guardado. Llénalo de nuevo.",
    );
    expect(window.localStorage.getItem("encaja:needs:v1")).toBe("{");
  });
});
