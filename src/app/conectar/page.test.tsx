import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ConnectPage from "./page";

const mocks = vi.hoisted(() => ({
  enabled: true,
  lists: 10,
  user: null as { id: string } | null,
  limit: 1,
}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("@/server/auth", () => ({ optionalUser: async () => mocks.user }));
vi.mock("@/modules/assistant/config", () => ({
  assistantConfig: () => ({
    enabled: mocks.enabled,
    address: "https://encaja.example/api/mcp",
    initialDailyLimit: 1,
    connectorName: "encaja",
    claudeConnectorsUrl: "https://claude.ai/customize/connectors",
    chatgptPluginsUrl: "https://chatgpt.com/plugins",
  }),
}));
vi.mock("@/modules/assistant/spending", () => ({
  getDailyLimit: async () => mocks.limit,
}));
vi.mock("@/modules/credits/config", () => ({
  creditsConfig: () => ({ assistantLists: mocks.lists }),
}));

beforeEach(() => {
  Object.assign(mocks, { enabled: true, lists: 10, user: null, limit: 1 });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function show() {
  const page = await ConnectPage();
  const [price, choices] = [page.props.children.props.children].flat();
  const Price = price.type;
  render(
    <>
      {page.props.title}
      {await Price(price.props)}
      {choices}
    </>,
  );
}

const text = () => document.body.textContent;

describe("/conectar", () => {
  it("does not exist while access is off", async () => {
    mocks.enabled = false;

    await expect(ConnectPage()).rejects.toThrow("not found");
  });

  it("says the price and the starting limit to a visitor", async () => {
    await show();

    expect(text()).toContain(
      "Conectar es gratis. Desde tu asistente, 1 crédito paga 10 listas nuevas.",
    );
    expect(text()).toContain(
      "Al empezar, puede gastar hasta 1 crédito al día.",
    );
    expect(text()).toContain("Necesitas una cuenta de encaja");
    expect(screen.queryByRole("link", { name: "Cambiar límite" })).toBeNull();
  });

  it("says the renter's own limit, with a link to change it", async () => {
    Object.assign(mocks, { user: { id: "renter" }, limit: 3 });

    await show();

    expect(text()).toContain("Puede gastar hasta 3 créditos al día.");
    expect(
      screen.getByRole("link", { name: "Cambiar límite" }).getAttribute("href"),
    ).toBe("/cuenta");
  });

  it("says when the limit lets nothing be spent", async () => {
    Object.assign(mocks, { user: { id: "renter" }, limit: 0 });

    await show();

    expect(text()).toContain("Tu límite es 0: no puede gastar créditos.");
  });

  it("follows the credit settings", async () => {
    mocks.lists = 1;

    await show();

    expect(text()).toContain("una lista nueva cuesta 1 crédito.");
  });

  it("opens Claude's form with the name and the address filled in", async () => {
    await show();

    const link = screen.getByRole("link", { name: "Agregar a Claude" });
    const url = new URL(link.getAttribute("href")!);
    expect(url.origin + url.pathname).toBe(
      "https://claude.ai/customize/connectors",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      modal: "add-custom-connector",
      connectorName: "encaja",
      connectorUrl: "https://encaja.example/api/mcp",
    });
  });

  it("gives ChatGPT's steps and their limits", async () => {
    await show();

    expect(
      screen.getByRole("link", { name: "Abrir ChatGPT" }).getAttribute("href"),
    ).toBe("https://chatgpt.com/plugins");
    expect(screen.getAllByRole("listitem")).toHaveLength(6);
    expect(text()).toContain("Hazlo desde una computadora");
    expect(text()).toContain("quien lo administra");
  });

  it("copies the address", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await show();

    fireEvent.click(screen.getByRole("button", { name: "Copiar: Dirección" }));

    await screen.findByRole("button", { name: "Copiado: Dirección" });
    expect(writeText).toHaveBeenCalledWith("https://encaja.example/api/mcp");
  });

  it("leaves the address selected when copying fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("navigator", {
      clipboard: { writeText: async () => Promise.reject(new Error("denied")) },
    });
    await show();

    fireEvent.click(screen.getByRole("button", { name: "Copiar: Dirección" }));

    await screen.findByRole("button", { name: "Cópialo a mano: Dirección" });
    await waitFor(() =>
      expect(getSelection()?.toString()).toBe("https://encaja.example/api/mcp"),
    );
  });
});
