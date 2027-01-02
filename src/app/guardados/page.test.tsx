import { cleanup, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SavedHomesPage from "./page";

const mocks = vi.hoisted(() => ({
  optionalUser: vi.fn(),
  getSavedHomes: vi.fn(),
  move: vi.fn(),
  read: vi.fn(),
}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/server/auth", () => ({ optionalUser: mocks.optionalUser }));
vi.mock("@/modules/districts/data", () => ({
  listDistricts: async () => [{ slug: "lince", name: "Lince" }],
}));
vi.mock("@/modules/saved-homes/data", () => ({
  getSavedHomes: mocks.getSavedHomes,
}));
vi.mock("@/modules/saved-homes/actions", () => ({
  moveSavedHomesAction: mocks.move,
  readSavedHomesAction: mocks.read,
  removeHomeAction: vi.fn(),
  undoRemoveAction: vi.fn(),
}));

const kept = {
  id: "extracto/G1",
  kind: "room",
  district: "lince",
  savedAt: "2026-12-12T12:00:00.000Z",
};
const view = {
  status: "gone",
  id: kept.id,
  storedIds: [kept.id],
  kind: "room",
  savedAt: kept.savedAt,
  districtSlug: "lince",
  districtName: "Lince",
};

function setKeys(value: string) {
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", value);
  vi.stubEnv("CLERK_SECRET_KEY", value);
}

describe("/guardados", () => {
  beforeEach(() => {
    window.localStorage.setItem(
      "encaja:saved-homes:v1",
      JSON.stringify([{ ...kept, price: null }]),
    );
    mocks.optionalUser.mockReset().mockResolvedValue(null);
    mocks.getSavedHomes.mockReset().mockResolvedValue([]);
    mocks.read.mockReset().mockResolvedValue([view]);
    mocks.move.mockReset().mockResolvedValue({ handledIds: [kept.id] });
  });

  it("shows this browser's homes while signed out, and that signing in moves them", async () => {
    setKeys("set");
    render(await SavedHomesPage());

    await screen.findByText("Habitación en Lince");
    screen.getByText(/Ingresa y pasan a tu cuenta\./);
    expect(mocks.getSavedHomes).not.toHaveBeenCalled();
    expect(mocks.move).not.toHaveBeenCalled();
  });

  it("doesn't mention signing in while accounts are off", async () => {
    setKeys("");
    render(await SavedHomesPage());

    await screen.findByText("Habitación en Lince");
    screen.getByText(/Están solo en este navegador/);
    expect(screen.queryByText(/Ingresa/)).toBeNull();
  });

  it("offers to compare saved homes, but not projects alone", async () => {
    setKeys("set");
    render(await SavedHomesPage());
    const link = await screen.findByRole("link", {
      name: "Comparar guardados",
    });
    expect(link.getAttribute("href")).toBe("/comparar");
    cleanup();

    window.localStorage.setItem(
      "encaja:saved-homes:v1",
      JSON.stringify([{ ...kept, kind: "project", price: null }]),
    );
    render(await SavedHomesPage());
    await screen.findByText("Habitación en Lince");
    expect(screen.queryByRole("link", { name: /Comparar/ })).toBeNull();
  });

  it("moves this browser's homes to the account once signed in", async () => {
    mocks.optionalUser.mockResolvedValue({ id: "owner-1" });
    render(await SavedHomesPage());

    await screen.findByText(/Aún no tienes guardados/);
    expect(mocks.move).toHaveBeenCalledExactlyOnceWith([kept]);
    expect(mocks.read).not.toHaveBeenCalled();
    expect(window.localStorage.getItem("encaja:saved-homes:v1")).toBe("[]");
  });
});
