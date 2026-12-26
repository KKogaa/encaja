import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConnectedAssistant } from "./assistants";
import { MyAssistants } from "./my-assistants";

const claude: ConnectedAssistant = {
  id: "a1",
  clientId: "https://claude.ai/client.json",
  name: "Claude",
  connected: true,
  lastUsedAt: new Date("2026-12-26T15:00:00Z"),
};

const chatgpt: ConnectedAssistant = {
  id: "a2",
  clientId: "https://chatgpt.com/client.json",
  name: "ChatGPT",
  connected: true,
  lastUsedAt: new Date("2026-12-19T15:00:00Z"),
};

const custom: ConnectedAssistant = {
  id: "a3",
  clientId: "https://other.example/oauth.json",
  name: "Buscador <b>prueba</b>",
  connected: true,
  lastUsedAt: new Date("2026-12-20T15:00:00Z"),
};

const noop = async () => {};

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("MyAssistants", () => {
  it("shows connected assistants with their host, last use and shared daily limit", () => {
    vi.setSystemTime(new Date("2026-12-26T18:00:00Z"));
    render(
      <MyAssistants
        assistants={[claude, chatgpt]}
        dailyLimit={1}
        listsPerCredit={10}
        disconnect={noop}
        allow={noop}
        saveDailyLimit={noop}
      />,
    );

    expect(screen.getByText("Claude")).toBeDefined();
    expect(screen.getByText(/claude\.ai/)).toBeDefined();
    expect(screen.getByText("Último uso: hoy")).toBeDefined();
    expect(screen.getByText("ChatGPT")).toBeDefined();
    expect(screen.getByText(/chatgpt\.com/)).toBeDefined();
    expect(screen.getByText("Último uso: 19 dic. 2026")).toBeDefined();
    expect(
      screen.getByLabelText("Pueden gastar al día, entre todos"),
    ).toBeDefined();
    expect(
      screen.getByText(
        "1 crédito paga 10 listas nuevas. Ver lo ya pagado es gratis.",
      ),
    ).toBeDefined();
    expect(
      screen
        .getByRole("link", { name: "Agregar otro asistente" })
        .getAttribute("href"),
    ).toBe("/conectar");
    expect(screen.queryByText(/Clave/)).toBeNull();
  });

  it("shows a custom self-declared name as plain text beside its host", () => {
    const { container } = render(
      <MyAssistants
        assistants={[custom]}
        dailyLimit={1}
        listsPerCredit={10}
        disconnect={noop}
        allow={noop}
        saveDailyLimit={noop}
      />,
    );

    expect(screen.getByText("Buscador <b>prueba</b>")).toBeDefined();
    expect(screen.getByText(/other\.example/)).toBeDefined();
    expect(container.querySelector("b")).toBeNull();
  });

  it("disconnects and allows an assistant again in place", async () => {
    const disconnect = vi.fn(noop);
    const allow = vi.fn(noop);
    render(
      <MyAssistants
        assistants={[claude, chatgpt]}
        dailyLimit={1}
        listsPerCredit={10}
        disconnect={disconnect}
        allow={allow}
        saveDailyLimit={noop}
      />,
    );

    click("Desconectar: Claude");
    expect(
      await screen.findByText("Desconectado. Ya no puede usar encaja."),
    ).toBeDefined();
    expect(disconnect).toHaveBeenCalledExactlyOnceWith("a1");
    expect(
      screen.getByRole("button", { name: "Desconectar: ChatGPT" }),
    ).toBeDefined();

    click("Permitir de nuevo: Claude");
    await waitFor(() =>
      expect(
        screen.queryByText("Desconectado. Ya no puede usar encaja."),
      ).toBeNull(),
    );
    expect(allow).toHaveBeenCalledExactlyOnceWith("a1");
  });

  it("shows the pending label only on the row being disconnected", () => {
    render(
      <MyAssistants
        assistants={[claude, chatgpt]}
        dailyLimit={1}
        listsPerCredit={10}
        disconnect={() => new Promise<never>(() => {})}
        allow={noop}
        saveDailyLimit={noop}
      />,
    );

    click("Desconectar: Claude");

    expect(
      screen.getByRole("button", { name: "Desconectando…: Claude" }),
    ).toBeDefined();
    expect(
      (
        screen.getByRole("button", {
          name: "Desconectar: ChatGPT",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });

  it("says when disconnecting fails and lets the renter try again", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const disconnect = vi.fn(noop).mockRejectedValueOnce(new Error("down"));
    render(
      <MyAssistants
        assistants={[claude, chatgpt]}
        dailyLimit={1}
        listsPerCredit={10}
        disconnect={disconnect}
        allow={noop}
        saveDailyLimit={noop}
      />,
    );

    click("Desconectar: Claude");
    expect((await screen.findByRole("alert")).textContent).toBe(
      "No se pudo desconectar. Claude sigue conectado. Inténtalo de nuevo.",
    );

    click("Desconectar: Claude");
    expect(
      await screen.findByText("Desconectado. Ya no puede usar encaja."),
    ).toBeDefined();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says when allowing again fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    render(
      <MyAssistants
        assistants={[{ ...claude, connected: false }]}
        dailyLimit={1}
        listsPerCredit={10}
        disconnect={noop}
        allow={async () => {
          throw new Error("down");
        }}
        saveDailyLimit={noop}
      />,
    );

    click("Permitir de nuevo: Claude");
    expect((await screen.findByRole("alert")).textContent).toBe(
      "No se pudo permitir de nuevo a Claude. Inténtalo de nuevo.",
    );
  });

  it("shows one install link, no empty list and a working daily limit when none is connected", async () => {
    const save = vi.fn(noop);
    render(
      <MyAssistants
        assistants={[]}
        dailyLimit={1}
        listsPerCredit={10}
        disconnect={noop}
        allow={noop}
        saveDailyLimit={save}
      />,
    );

    expect(screen.getByText("Todavía no conectas ninguno.")).toBeDefined();
    expect(screen.queryByRole("list")).toBeNull();
    expect(
      screen
        .getByRole("link", { name: "Agregar a Claude o ChatGPT" })
        .getAttribute("href"),
    ).toBe("/conectar");

    fireEvent.change(screen.getByLabelText("Puede gastar al día"), {
      target: { value: "3" },
    });
    click("Guardar");
    expect(await screen.findByText("Guardado.")).toBeDefined();
    expect(save).toHaveBeenCalledExactlyOnceWith(3);
  });

  it("says plainly when 1 credit pays 1 list and when the limit is 0", () => {
    const { rerender } = render(
      <MyAssistants
        assistants={[claude]}
        dailyLimit={1}
        listsPerCredit={1}
        disconnect={noop}
        allow={noop}
        saveDailyLimit={noop}
      />,
    );
    expect(
      screen.getByText(
        "Una lista nueva cuesta 1 crédito. Ver lo ya pagado es gratis.",
      ),
    ).toBeDefined();

    rerender(
      <MyAssistants
        assistants={[claude, chatgpt]}
        dailyLimit={0}
        listsPerCredit={10}
        disconnect={noop}
        allow={noop}
        saveDailyLimit={noop}
      />,
    );
    expect(
      screen.getByText(
        "No pueden gastar créditos. Pueden ver lo ya pagado y usar las listas que queden.",
      ),
    ).toBeDefined();
  });

  it("tracks pending and failure state independently per row", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const deferred = new Map<
      string,
      { resolve: () => void; reject: (error: Error) => void }
    >();
    const disconnect = vi.fn(
      (id: string) =>
        new Promise<void>((resolve, reject) => {
          deferred.set(id, { resolve, reject });
        }),
    );
    render(
      <MyAssistants
        assistants={[claude, chatgpt]}
        dailyLimit={1}
        listsPerCredit={10}
        disconnect={disconnect}
        allow={noop}
        saveDailyLimit={noop}
      />,
    );

    click("Desconectar: Claude");
    click("Desconectar: ChatGPT");
    expect(
      screen.getByRole("button", { name: "Desconectando…: Claude" }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Desconectando…: ChatGPT" }),
    ).toBeDefined();

    deferred.get("a2")!.reject(new Error("down"));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Desconectando…: Claude" }),
    ).toBeDefined();
    expect(
      (
        screen.getByRole("button", {
          name: "Desconectar: ChatGPT",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);

    deferred.get("a1")!.resolve();
    expect(
      await screen.findByText("Desconectado. Ya no puede usar encaja."),
    ).toBeDefined();
    expect(screen.getByRole("alert").textContent).toBe(
      "No se pudo desconectar. ChatGPT sigue conectado. Inténtalo de nuevo.",
    );
  });

  it("falls back to the raw clientId for non-hierarchical URLs", () => {
    render(
      <MyAssistants
        assistants={[
          { ...claude, clientId: "urn:example:assistant", name: undefined },
        ]}
        dailyLimit={1}
        listsPerCredit={10}
        disconnect={noop}
        allow={noop}
        saveDailyLimit={noop}
      />,
    );

    expect(screen.getByText("urn:example:assistant")).toBeDefined();
  });

  it("falls back to the host when an assistant has not sent a name", () => {
    render(
      <MyAssistants
        assistants={[{ ...claude, name: undefined }]}
        dailyLimit={1}
        listsPerCredit={10}
        disconnect={noop}
        allow={noop}
        saveDailyLimit={noop}
      />,
    );

    expect(screen.getByText("claude.ai")).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Desconectar: claude.ai" }),
    ).toBeDefined();
  });
});
