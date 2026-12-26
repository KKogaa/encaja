import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConnectAssistant } from "./connect-assistant";

const expiresAt = new Date("2027-03-23T15:00:00Z");
const connect = async () => ({ token: "encaja_prueba", expiresAt });
const disconnect = async () => {};
const saveDailyLimit = async () => {};

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

describe("ConnectAssistant", () => {
  it("shows the new key once, with its address and expiry", async () => {
    render(
      <ConnectAssistant
        connection={{ status: "none" }}
        connect={connect}
        disconnect={disconnect}
        dailyLimit={1}
        listsPerCredit={10}
        saveDailyLimit={saveDailyLimit}
      />,
    );
    click("Conectar mi asistente");

    expect(await screen.findByText("encaja_prueba")).toBeDefined();
    expect(screen.getByText(/\/api\/mcp$/)).toBeDefined();
    expect(screen.getByText(/Conectado hasta el 23 mar/)).toBeDefined();
  });

  it("disconnects without showing the key again", async () => {
    const end = vi.fn(disconnect);
    render(
      <ConnectAssistant
        connection={{ status: "active", expiresAt }}
        connect={connect}
        disconnect={end}
        dailyLimit={1}
        listsPerCredit={10}
        saveDailyLimit={saveDailyLimit}
      />,
    );
    expect(screen.queryByText("Clave (Bearer)")).toBeNull();
    click("Desconectar");

    await vi.waitFor(() => expect(end).toHaveBeenCalledOnce());
  });

  it("says when the connection expired and when a change failed", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    render(
      <ConnectAssistant
        connection={{ status: "expired", expiresAt }}
        connect={async () => {
          throw new Error("down");
        }}
        disconnect={disconnect}
        dailyLimit={1}
        listsPerCredit={10}
        saveDailyLimit={saveDailyLimit}
      />,
    );
    expect(screen.getByText("La conexión venció.")).toBeDefined();
    click("Conectar mi asistente");

    expect(await screen.findByRole("alert")).toBeDefined();
  });

  it("says what it is doing while a change is on its way", () => {
    const pending = () => new Promise<never>(() => {});
    render(
      <ConnectAssistant
        connection={{ status: "active", expiresAt }}
        connect={connect}
        disconnect={pending}
        dailyLimit={1}
        listsPerCredit={10}
        saveDailyLimit={pending}
      />,
    );
    click("Guardar");
    click("Desconectar");

    expect(screen.getByRole("button", { name: "Guardando…" })).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Desconectando…" }),
    ).toBeDefined();
  });

  it("says it is connecting", () => {
    render(
      <ConnectAssistant
        connection={{ status: "none" }}
        connect={() => new Promise<never>(() => {})}
        disconnect={disconnect}
        dailyLimit={1}
        listsPerCredit={10}
        saveDailyLimit={saveDailyLimit}
      />,
    );
    click("Conectar mi asistente");

    expect(screen.getByRole("button", { name: "Conectando…" })).toBeDefined();
  });

  const cost = "Una lista nueva cuesta 1 crédito, que paga 10 listas.";
  const free = "Ver lo ya pagado es gratis.";
  const none =
    "No puede gastar créditos. Puede ver lo ya pagado y usar las listas que le queden.";
  const active = { status: "active", expiresAt } as const;

  it.each([
    [
      { status: "none" },
      2,
      `${cost} ${free} Podrá gastar hasta 2 créditos al día.`,
    ],
    [{ status: "none" }, 0, `${cost} ${none}`],
    [active, 2, `${cost} ${free}`],
    [active, 0, none],
  ] as const)("says what it can spend: %o, %i", (connection, limit, text) => {
    render(
      <ConnectAssistant
        connection={connection}
        connect={connect}
        disconnect={disconnect}
        dailyLimit={limit}
        listsPerCredit={10}
        saveDailyLimit={saveDailyLimit}
      />,
    );

    expect(screen.getByText(text)).toBeDefined();
  });

  it("saves the daily limit and says if it could not", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const save = vi.fn(saveDailyLimit).mockRejectedValueOnce(new Error("down"));
    render(
      <ConnectAssistant
        connection={{ status: "active", expiresAt }}
        connect={connect}
        disconnect={disconnect}
        dailyLimit={1}
        listsPerCredit={10}
        saveDailyLimit={save}
      />,
    );
    fireEvent.change(screen.getByLabelText("Puede gastar al día"), {
      target: { value: "3" },
    });
    click("Guardar");
    expect(await screen.findByText(/No se pudo/)).toBeDefined();
    click("Guardar");

    expect(await screen.findByText("Guardado.")).toBeDefined();
    expect(save).toHaveBeenLastCalledWith(3);
  });
});
