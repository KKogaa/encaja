import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Needs } from "@/modules/needs/schema";
import type { StoredNeeds } from "@/modules/needs/storage";
import { assessListings } from "@/modules/shortlist/rank-listings";
import type { SharedHome } from "@/modules/shortlist/schema";
import { OwnAlertsView } from "./own-alerts";
import type { AlertLimit, Digest, OwnAlerts } from "./schema";

const needs: Needs = {
  budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
  districts: { slugs: ["miraflores"], priority: "must" },
};
const off: OwnAlerts = {
  limit: undefined,
  pause: undefined,
  digests: [],
};
const on: OwnAlerts = { ...off, limit: 3 };

function digest(
  id: string,
  homes: number,
  { hidden = 0, notLoaded = 0 } = {},
): Digest {
  const listings = Array.from({ length: homes }, (_, index): SharedHome => ({
    id: `${id}/${index}`,
    facts: {
      ...nothingStated,
      rent: { amount: 1000 + index, currency: "PEN" },
      maintenance: "included",
      areaM2: 60,
      bedrooms: 2,
      district: "Miraflores",
    },
    source: { url: null },
    sharedBy: "Inmobiliaria de Prueba",
  }));
  const districts = [{ slug: "miraflores", name: "Miraflores" }];
  return {
    id,
    createdAt: new Date("2026-12-20T15:00:00Z"),
    currency: "PEN",
    matches: assessListings({ needs, listings, districts, rate: null }).homes,
    hidden,
    notLoaded,
    rate: "not_needed",
  };
}

function show({
  alerts,
  stored = { status: "saved", needs },
  save = async () => {},
  turnOff = async () => {},
}: {
  alerts: OwnAlerts;
  stored?: StoredNeeds;
  save?: (limit: AlertLimit) => Promise<void>;
  turnOff?: () => Promise<void>;
}) {
  return render(
    <OwnAlertsView
      needs={stored}
      alerts={alerts}
      priceFrom={990}
      save={save}
      turnOff={turnOff}
    />,
  );
}

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

describe("OwnAlertsView", () => {
  it("states the cost and turns alerts on with the chosen limit", async () => {
    const save = vi.fn(async () => {});
    show({ alerts: off, save });
    expect(
      screen.getByText(/Cada alerta cuesta 1 crédito y aparece aquí/),
    ).toBeDefined();
    expect(screen.queryByText("Desactivar alertas")).toBeNull();

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "5" } });
    click("Activar alertas");

    await vi.waitFor(() => expect(save).toHaveBeenCalledExactlyOnceWith(5));
  });

  it("turns alerts off", async () => {
    const turnOff = vi.fn(async () => {});
    show({ alerts: on, turnOff });
    click("Desactivar alertas");

    await vi.waitFor(() => expect(turnOff).toHaveBeenCalledOnce());
  });

  it.each([
    [off, "Activar alertas"],
    [on, "Guardar"],
  ])("shows a failed change above its button", async (alerts, name) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    show({
      alerts,
      save: async () => {
        throw new Error("down");
      },
    });
    click(name);

    const notice = await screen.findByRole("alert");
    expect(notice.textContent).toMatch(/No se pudo/);
    expect(notice.nextElementSibling?.textContent).toContain(name);
  });

  it("shows 5 homes of the latest alert and the rest on request", () => {
    show({ alerts: { ...on, digests: [digest("new", 7), digest("old", 1)] } });

    expect(screen.getByText("Alerta del 20 dic. 2026")).toBeDefined();
    const rest = screen.getByText("Ver 2 más").closest("details");
    expect(rest?.querySelectorAll("ol > li")).toHaveLength(2);
    expect(rest?.open).toBe(false);
    expect(screen.getByText("6").closest("details")).toBe(rest);
    expect(screen.getByText("7").closest("details")).toBe(rest);
    const earlier = screen.getByText("Alertas anteriores").closest("details");
    expect(earlier?.open).toBe(false);
  });

  it("says that a sent home is no longer available", () => {
    show({ alerts: { ...on, digests: [digest("gone", 0, { hidden: 1 })] } });

    expect(screen.getByText(/1 aviso ya no está disponible/)).toBeDefined();
    expect(screen.queryByText(/No pudimos cargar/)).toBeNull();
  });

  it("says once that sent homes couldn't be loaded, not that they are gone", () => {
    const outage = { notLoaded: 2 };
    show({
      alerts: {
        ...on,
        digests: [digest("outage", 1, outage), digest("old", 0, outage)],
      },
    });

    expect(
      screen.getByText(
        "No pudimos cargar todos los avisos compartidos. Vuelve a intentarlo en unos minutos.",
      ),
    ).toBeDefined();
    expect(screen.queryByText(/ya no está/)).toBeNull();
  });

  it.each([
    ["no_credits", "No tienes créditos."],
    ["alert_limit", "Tus alertas llegaron a su límite de este mes."],
  ] as const)("says why nothing arrives: %s", (pause, text) => {
    show({ alerts: { ...on, pause } });

    expect(screen.getByText(new RegExp(text))).toBeDefined();
  });

  it("offers to buy credits when they ran out", () => {
    show({ alerts: { ...on, pause: "no_credits" } });

    expect(
      screen
        .getByRole("link", { name: "Comprar créditos, desde S/ 9.90" })
        .getAttribute("href"),
    ).toBe("/creditos?volver=/alertas");
  });

  it.each(["balcony", "parking", "petsAllowed", "furnished"])(
    "does not say that a must-have %s stops alerts",
    (feature) => {
      const stored: StoredNeeds = {
        status: "saved",
        needs: { ...needs, [feature]: { priority: "must" } },
      };
      show({ alerts: on, stored });

      expect(screen.queryByText(/Los avisos no dicen/)).toBeNull();
      expect(
        screen.queryByRole("link", { name: "Cambiar mis necesidades" }),
      ).toBeNull();
    },
  );

  it("asks for a must-have when there is none", () => {
    const stored: StoredNeeds = {
      status: "saved",
      needs: {
        budget: { ...needs.budget, priority: "nice" },
        districts: { ...needs.districts, priority: "nice" },
      },
    };
    show({ alerts: off, stored });

    expect(screen.getByText(/Marca algo como obligatorio/)).toBeDefined();
  });

  it("asks for the needs first", () => {
    show({ alerts: off, stored: { status: "empty" } });

    expect(
      screen.getByRole("link", { name: "Indicar lo que necesito" }),
    ).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("puts the settings above past alerts only when alerts are off", () => {
    const digests = [digest("old", 1)];
    const before = () =>
      screen
        .getByText("Límite de gasto al mes")
        .compareDocumentPosition(screen.getByText("Alerta del 20 dic. 2026"));

    const { unmount } = show({ alerts: { ...off, digests } });
    expect(before()).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    unmount();
    show({ alerts: { ...on, digests } });
    expect(before()).toBe(Node.DOCUMENT_POSITION_PRECEDING);
  });

  it.each([
    [off, "Activar alertas", "Activando…"],
    [on, "Guardar", "Guardando…"],
    [on, "Desactivar alertas", "Desactivando…"],
  ])("says it is busy on the pressed button", async (alerts, name, busy) => {
    const pending = () => new Promise<void>(() => {});
    show({ alerts, save: pending, turnOff: pending });
    click(name);

    expect(await screen.findByRole("button", { name: busy })).toHaveProperty(
      "disabled",
      true,
    );
    expect(screen.getByRole("combobox")).toHaveProperty("disabled", true);
  });

  it("shows a failure to turn off above that button", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    show({
      alerts: on,
      turnOff: async () => {
        throw new Error("down");
      },
    });
    click("Desactivar alertas");

    const notice = await screen.findByRole("alert");
    expect(notice.nextElementSibling?.textContent).toBe("Desactivar alertas");
  });
});
