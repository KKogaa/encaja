import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConnectAssistant } from "./connect-assistant";

const expiresAt = new Date("2027-03-23T15:00:00Z");
const connect = async () => ({ token: "encaja_prueba", expiresAt });
const disconnect = async () => {};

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
      />,
    );
    expect(screen.getByText("La conexión venció.")).toBeDefined();
    click("Conectar mi asistente");

    expect(await screen.findByRole("alert")).toBeDefined();
  });
});
