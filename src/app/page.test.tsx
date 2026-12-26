import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import HomePage from "./page";

const mocks = vi.hoisted(() => ({
  optionalUser: vi.fn(),
  getOwnNeeds: vi.fn(),
  redirect: vi.fn((to: string) => {
    throw new Error(`redirect ${to}`);
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/server/auth", () => ({ optionalUser: mocks.optionalUser }));
vi.mock("@/modules/needs/data", () => ({ getOwnNeeds: mocks.getOwnNeeds }));
vi.mock("@/modules/needs/actions", () => ({ describeNeedsAction: vi.fn() }));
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
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(new Promise(() => {})));
  });

  it("asks a new renter what they need, with the AI notice", async () => {
    render(await HomePage());

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Encuentra el depa que encaja contigo.",
    );
    expect(screen.getByLabelText("Cuéntalo con tus palabras")).toBeDefined();
    expect(screen.getByText("Una IA en EE. UU. leerá tu texto.")).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Ver mis opciones" }),
    ).toBeDefined();
    expect(
      screen
        .getByRole("link", { name: "Llenar el formulario" })
        .getAttribute("href"),
    ).toBe("/necesidades");
    expect(
      screen.getByRole("link", { name: "Cuánto cuesta" }).getAttribute("href"),
    ).toBe("/creditos");
  });

  it("keeps today's box for a signed-in renter without saved needs", async () => {
    mocks.optionalUser.mockResolvedValue({ id: "user_1" });
    mocks.getOwnNeeds.mockResolvedValue({ status: "empty" });

    render(await HomePage());

    expect(screen.getByRole("button", { name: "Continuar" })).toBeDefined();
    expect(
      screen.getByRole("link", { name: "Cuánto cuesta" }).getAttribute("href"),
    ).toBe("/creditos");
  });

  it("sends an account with unreadable needs to the form", async () => {
    mocks.optionalUser.mockResolvedValue({ id: "user_1" });
    mocks.getOwnNeeds.mockResolvedValue({ status: "unreadable" });

    await expect(HomePage()).rejects.toThrow("redirect /necesidades");
    expect(mocks.getOwnNeeds).toHaveBeenCalledWith("user_1");
  });
});
