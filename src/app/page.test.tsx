import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { accountMark } from "@/server/account-mark";
import HomePage from "./page";

const mocks = vi.hoisted(() => ({
  optionalUser: vi.fn(),
  getOwnNeeds: vi.fn(),
  getCredits: vi.fn(),
  redirect: vi.fn((to: string) => {
    throw new Error(`redirect ${to}`);
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/server/auth", () => ({ optionalUser: mocks.optionalUser }));
vi.mock("@/modules/needs/data", () => ({ getOwnNeeds: mocks.getOwnNeeds }));
vi.mock("@/modules/credits/data", () => ({ getCredits: mocks.getCredits }));
vi.mock("@/modules/shortlist/own-shortlist", () => ({
  requestFor: () => "request",
}));
vi.mock("@/modules/visits/data", () => ({ getOwnVisits: async () => ({}) }));
vi.mock("@/modules/visits/actions", () => ({ saveVisitAction: vi.fn() }));
vi.mock("@/server/auth/config", () => ({ isClerkConfigured: () => false }));
vi.mock("@/server/auth/sign-in-button", () => ({ SignIn: () => null }));
vi.mock("@/modules/shortlist/actions", () => ({
  explainShortlistAction: vi.fn(),
}));
vi.mock("@/modules/districts/data", () => ({
  listDistricts: async () => [{ slug: "lince", name: "Lince" }],
}));

describe("HomePage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mocks.optionalUser.mockReset().mockResolvedValue(null);
    mocks.getOwnNeeds.mockReset();
    mocks.getCredits.mockReset().mockResolvedValue({
      balance: 3,
      freeRefinements: 0,
      refinementsPerCredit: 3,
      paid: [],
    });
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(new Promise(() => {})));
  });

  it("shows the floor with its gap, the tile that fits it and the line", async () => {
    const { container } = render(await HomePage());

    expect(container.querySelector("[data-gap]")).not.toBeNull();
    expect(container.querySelector("[data-loose-tile]")).not.toBeNull();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Encuentra el depa que encaja contigo.",
    );
  });

  it("opens as a chat that greets a new renter, with the AI notice", async () => {
    render(await HomePage());

    expect(
      screen.getByText(
        "Hola. Cuéntanos qué depa buscas: distrito, cuánto puedes pagar al mes y lo que no puede faltar.",
      ),
    ).toBeDefined();
    expect(
      screen.getByText(
        "Te mostramos los avisos que mejor encajan y por qué. Cubrimos los distritos de Lima Metropolitana.",
      ),
    ).toBeDefined();
    expect(screen.queryByText(/crédito/)).toBeNull();
    expect(screen.getByRole("textbox", { name: "Mensaje" })).toBeDefined();
    expect(screen.getByText("Una IA en EE. UU. leerá tu texto.")).toBeDefined();
    expect(screen.getByRole("button", { name: "Enviar" })).toBeDefined();
    expect(
      screen
        .getByRole("link", { name: "Llenar el formulario" })
        .getAttribute("href"),
    ).toBe("/necesidades");
    expect(
      screen.getByRole("link", { name: "Cuánto cuesta" }).getAttribute("href"),
    ).toBe("/creditos");
  });

  it("says what the first list costs to a signed-in renter without saved needs", async () => {
    mocks.optionalUser.mockResolvedValue({ id: "user_1" });
    mocks.getOwnNeeds.mockResolvedValue({ status: "empty" });

    render(await HomePage());

    expect(
      screen.getByText(
        "Una lista cuesta 1 crédito e incluye 3 ajustes. Te quedan 3 créditos. Si nada encaja, no pagas.",
      ),
    ).toBeDefined();
    expect(mocks.getCredits).toHaveBeenCalledWith("user_1", "shortlist");
    expect(
      screen.getByRole("link", { name: "Cuánto cuesta" }).getAttribute("href"),
    ).toBe("/creditos");
  });

  it("opens needs that were already paid for without paying", async () => {
    mocks.optionalUser.mockResolvedValue({ id: "user_1" });
    mocks.getOwnNeeds.mockResolvedValue({
      status: "saved",
      needs: {
        budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
        districts: { slugs: ["lince"], priority: "must" },
      },
    });
    mocks.getCredits.mockResolvedValue({
      balance: 2,
      freeRefinements: 3,
      refinementsPerCredit: 3,
      paid: ["request"],
    });

    render(await HomePage());

    const init = vi.mocked(fetch).mock.calls[0]?.[1];
    expect(JSON.parse(String(init?.body)).forwardedProps).toMatchObject({
      intent: "show",
      account: accountMark("user_1"),
      pay: false,
    });
  });

  it("sends an account with unreadable needs to the form", async () => {
    mocks.optionalUser.mockResolvedValue({ id: "user_1" });
    mocks.getOwnNeeds.mockResolvedValue({ status: "unreadable" });

    await expect(HomePage()).rejects.toThrow("redirect /necesidades");
    expect(mocks.getOwnNeeds).toHaveBeenCalledWith("user_1");
  });
});
