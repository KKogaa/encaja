import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SaveButton } from "@/modules/saved-homes/save-button";
import AlertsPage from "./alertas/page";
import HomePage from "./page";

const mocks = vi.hoisted(() => ({
  optionalUser: vi.fn(),
  getSavedHomeIds: vi.fn(),
}));

function CardStub() {
  return (
    <SaveButton
      id="extracto/H1"
      title="Habitación en Lince"
      facts={{ homeKind: "private_room", district: "Lince", rent: null }}
    />
  );
}

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/server/auth", () => ({ optionalUser: mocks.optionalUser }));
vi.mock("@/server/auth/config", () => ({ isClerkConfigured: () => false }));
vi.mock("@/modules/needs/start-needs", () => ({ StartNeeds: CardStub }));
vi.mock("@/modules/alerts/own-alerts", () => ({ OwnAlertsView: CardStub }));
vi.mock("@/modules/alerts/config", () => ({
  alertsConfig: () => ({ enabled: true }),
}));
vi.mock("@/modules/alerts/actions", () => ({
  setAlertLimitAction: vi.fn(),
  turnOffAlertsAction: vi.fn(),
}));
vi.mock("@/modules/alerts/data", () => ({ getOwnAlerts: async () => ({}) }));
vi.mock("@/modules/needs/data", () => ({
  getOwnNeeds: async () => ({ status: "empty" }),
}));
vi.mock("@/modules/credits/data", () => ({
  getCredits: async () => ({ paid: [] }),
}));
vi.mock("@/modules/shortlist/own-shortlist", () => ({ requestFor: vi.fn() }));
vi.mock("@/modules/shortlist/actions", () => ({
  explainShortlistAction: vi.fn(),
}));
vi.mock("@/modules/visits/data", () => ({ getOwnVisits: async () => ({}) }));
vi.mock("@/modules/visits/actions", () => ({ saveVisitAction: vi.fn() }));
vi.mock("@/modules/districts/data", () => ({
  listDistricts: async () => [{ slug: "lince", name: "Lince" }],
}));
vi.mock("@/modules/saved-homes/data", () => ({
  getSavedHomeIds: mocks.getSavedHomeIds,
}));
vi.mock("@/modules/saved-homes/actions", () => ({
  moveSavedHomesAction: vi.fn(),
  removeHomeAction: vi.fn(),
  saveHomeAction: vi.fn(),
}));

describe("the save control on a card", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mocks.optionalUser.mockReset().mockResolvedValue({ id: "owner-1" });
    mocks.getSavedHomeIds.mockReset().mockResolvedValue(["extracto/H1"]);
  });

  it.each([
    ["the chat", HomePage],
    ["/alertas", AlertsPage],
  ])("shows in %s what the account has saved", async (_place, page) => {
    render(await page());

    screen.getByRole("button", { name: "Guardado: Habitación en Lince" });
    expect(mocks.getSavedHomeIds).toHaveBeenCalledExactlyOnceWith("owner-1");
  });

  it("saves in this browser from the chat while signed out", async () => {
    mocks.optionalUser.mockResolvedValue(null);
    render(await HomePage());

    fireEvent.click(
      screen.getByRole("button", { name: "Guardar: Habitación en Lince" }),
    );
    screen.getByRole("button", { name: "Guardado: Habitación en Lince" });
    expect(window.localStorage.getItem("encaja:saved-homes:v1")).toContain(
      "extracto/H1",
    );
    expect(mocks.getSavedHomeIds).not.toHaveBeenCalled();
  });
});
