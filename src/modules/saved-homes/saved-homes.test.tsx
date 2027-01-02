import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import { SaveButton, SaveOutcomeNote } from "./save-button";
import { SavedHomesProvider } from "./saved-homes-provider";
import { SavedList } from "./saved-list";
import type { SavedSummary, SavedHomeView } from "./schema";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

const facts: SavedSummary = {
  kind: "home",
  district: "Lince",
  price: { amount: 2500, currency: "PEN" },
};
const noMove = async () => ({ handledIds: [] });

const liveHome = {
  status: "live",
  id: "extracto/H1",
  storedIds: ["extracto/H1"],
  savedAt: "2026-12-15T12:00:00.000Z",
  kind: "home",
  districtSlug: "lince",
  home: {
    id: "extracto/H1",
    facts: {
      ...nothingStated,
      homeKind: "whole_home",
      district: "Lince",
      bedrooms: 2,
      areaM2: 70,
      rent: { amount: 2500, currency: "PEN" },
      maintenance: { amount: 200, currency: "PEN" },
    },
    source: { url: "https://portal.example/h1" },
    sharedBy: "Portal Ejemplo",
    address: "Av. Los Cedros 1480",
  },
} satisfies SavedHomeView;

const goneHome: SavedHomeView = {
  status: "gone",
  id: "extracto/G1",
  storedIds: ["extracto/G1"],
  savedAt: "2026-12-12T12:00:00.000Z",
  kind: "room",
  districtSlug: "lince",
  districtName: "Lince",
};

const notLoadedHome: SavedHomeView = {
  status: "not_loaded",
  id: "extracto/N1",
  storedIds: ["extracto/N1"],
  savedAt: "2026-12-11T12:00:00.000Z",
  kind: "home",
  districtSlug: "san-isidro",
  districtName: "San Isidro",
};

beforeEach(() => {
  refresh.mockReset();
});

describe("SaveButton", () => {
  it("renders nothing outside the provider or for pasted adverts", () => {
    const { container } = render(
      <SaveButton id="extracto/H1" title="Depa en Lince" home={facts} />,
    );
    expect(container.innerHTML).toBe("");

    const { container: pasted } = render(
      <SavedHomesProvider
        move={noMove}
        initialIds={[]}
        save={vi.fn()}
        remove={vi.fn()}
      >
        <SaveButton id="listing_1" title="Depa en Lince" home={facts} />
      </SavedHomesProvider>,
    );
    expect(pasted.innerHTML).toBe("");
  });

  it("saves optimistically, shows Ver guardados, and undoes", async () => {
    const save = vi.fn().mockResolvedValue("saved");
    const remove = vi.fn().mockResolvedValue("removed");
    render(
      <SavedHomesProvider
        move={noMove}
        initialIds={[]}
        save={save}
        remove={remove}
      >
        <SaveButton id="extracto/H1" title="Depa en Lince" home={facts} />
        <SaveOutcomeNote id="extracto/H1" />
      </SavedHomesProvider>,
    );

    const button = screen.getByRole("button", {
      name: "Guardar: Depa en Lince",
    });
    expect(button.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(button);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    await screen.findByRole("link", { name: "Ver guardados" });
    expect(save).toHaveBeenCalledWith({ id: "extracto/H1" });

    fireEvent.click(button);
    expect(button.getAttribute("aria-pressed")).toBe("false");
    await waitFor(() => {
      expect(remove).toHaveBeenCalledWith({ id: "extracto/H1" });
    });
  });

  it.each([
    ["full", "Ya tienes 50 guardados, el máximo."],
    ["gone", "Este aviso ya no está publicado en encaja. No se guardó."],
    ["not_loaded", "No se pudo guardar. Intenta de nuevo."],
  ] as const)(
    "reverts and reports when save returns %s",
    async (result, text) => {
      const save = vi.fn().mockResolvedValue(result);
      render(
        <SavedHomesProvider
          move={noMove}
          initialIds={[]}
          save={save}
          remove={vi.fn()}
        >
          <SaveButton id="extracto/H1" title="Depa en Lince" home={facts} />
          <SaveOutcomeNote id="extracto/H1" />
        </SavedHomesProvider>,
      );

      const button = screen.getByRole("button", { name: /Depa en Lince/ });
      fireEvent.click(button);

      await screen.findByText(new RegExp(text));
      expect(button.getAttribute("aria-pressed")).toBe("false");
    },
  );

  it("reverts when save rejects", async () => {
    const save = vi.fn().mockRejectedValue(new Error("network"));
    render(
      <SavedHomesProvider
        move={noMove}
        initialIds={[]}
        save={save}
        remove={vi.fn()}
      >
        <SaveButton id="extracto/H1" title="Depa en Lince" home={facts} />
        <SaveOutcomeNote id="extracto/H1" />
      </SavedHomesProvider>,
    );

    const button = screen.getByRole("button", { name: /Depa en Lince/ });
    fireEvent.click(button);

    await screen.findByText("No se pudo guardar. Intenta de nuevo.");
    expect(button.getAttribute("aria-pressed")).toBe("false");
  });

  it("serializes rapid save then remove so remove runs after save settles", async () => {
    let finishSave!: (result: "saved") => void;
    const order: string[] = [];
    const save = vi.fn(
      () =>
        new Promise<"saved">((resolve) => {
          order.push("save-start");
          finishSave = (result) => {
            order.push("save-end");
            resolve(result);
          };
        }),
    );
    const remove = vi.fn(async () => {
      order.push("remove");
      return "removed" as const;
    });

    render(
      <SavedHomesProvider
        move={noMove}
        initialIds={[]}
        save={save}
        remove={remove}
      >
        <SaveButton id="extracto/H1" title="Depa en Lince" home={facts} />
        <SaveOutcomeNote id="extracto/H1" />
      </SavedHomesProvider>,
    );

    const button = screen.getByRole("button", { name: /Depa en Lince/ });
    fireEvent.click(button);
    expect(button.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(button);
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(remove).not.toHaveBeenCalled();

    finishSave("saved");
    await waitFor(() => {
      expect(remove).toHaveBeenCalledWith({ id: "extracto/H1" });
    });
    expect(order).toEqual(["save-start", "save-end", "remove"]);
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByRole("link", { name: "Ver guardados" })).toBeNull();
  });
});

describe("SavedList", () => {
  it("shows empty state with link to /opciones", () => {
    render(<SavedList initialHomes={[]} remove={vi.fn()} undo={vi.fn()} />);

    screen.getByText(/Aún no tienes guardados/);
    expect(
      screen
        .getByRole("link", { name: "Ver mis opciones" })
        .getAttribute("href"),
    ).toBe("/opciones");
  });

  it("renders live, gone and not_loaded cards with the error banner", () => {
    render(
      <SavedList
        initialHomes={[liveHome, goneHome, notLoadedHome]}
        remove={vi.fn()}
        undo={vi.fn()}
      />,
    );

    screen.getByText("Depa en Av. Los Cedros 1480");
    screen.getByText("S/ 2,700");
    expect(screen.queryByText(/Por qué encaja|Por confirmar/)).toBeNull();

    screen.getByText("Ya no está publicado en encaja");
    screen.getByText("Habitación en Lince");
    screen.getByText("Lo guardaste el 12 dic");

    screen.getByText(
      "No pudimos cargar 1 de tus guardados. No se han borrado.",
    );
    screen.getByText("No se pudo cargar");
    screen.getByText("Depa entero en San Isidro");

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("removes a home, moves focus to Deshacer, and restores it with focus on the title", async () => {
    const remove = vi.fn().mockResolvedValue("removed");
    const undo = vi.fn().mockResolvedValue("saved");
    render(<SavedList initialHomes={[goneHome]} remove={remove} undo={undo} />);

    fireEvent.click(
      screen.getByRole("button", { name: "Quitar Habitación en Lince" }),
    );
    const undoButton = await screen.findByRole("button", { name: "Deshacer" });
    expect(document.activeElement).toBe(undoButton);
    screen.getByText("Quitaste Habitación en Lince.");
    expect(remove).toHaveBeenCalledWith({ id: "extracto/G1" });

    fireEvent.click(undoButton);
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe("Habitación en Lince");
    });
    expect(undo).toHaveBeenCalledWith({
      id: "extracto/G1",
      kind: "room",
      district: "lince",
      savedAt: "2026-12-12T12:00:00.000Z",
    });
  });

  it("puts the card back with an error message when remove fails", async () => {
    const remove = vi.fn().mockRejectedValue(new Error("boom"));
    render(
      <SavedList initialHomes={[goneHome]} remove={remove} undo={vi.fn()} />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Quitar Habitación en Lince" }),
    );
    await screen.findByText("No se pudo quitar. Intenta de nuevo.");
    screen.getByText("Habitación en Lince");
  });

  it("updates items when initialHomes changes after retry while keeping removed rows", async () => {
    const remove = vi.fn().mockResolvedValue("removed");
    const recovered: SavedHomeView = {
      ...liveHome,
      id: "extracto/N1",
      home: { ...liveHome.home, id: "extracto/N1" },
    };
    const { rerender } = render(
      <SavedList
        initialHomes={[goneHome, notLoadedHome]}
        remove={remove}
        undo={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Quitar Habitación en Lince" }),
    );
    await screen.findByText("Quitaste Habitación en Lince.");
    screen.getByText(
      "No pudimos cargar 1 de tus guardados. No se han borrado.",
    );

    rerender(
      <SavedList initialHomes={[recovered]} remove={remove} undo={vi.fn()} />,
    );

    screen.getByText("Depa en Av. Los Cedros 1480");
    screen.getByText("Quitaste Habitación en Lince.");
    expect(
      screen.queryByText(
        "No pudimos cargar 1 de tus guardados. No se han borrado.",
      ),
    ).toBeNull();
  });

  it("shows maintenance when both rent and maintenance have no currency", () => {
    const noCurrency: SavedHomeView = {
      ...liveHome,
      home: {
        ...liveHome.home,
        facts: {
          ...liveHome.home.facts,
          rent: { amount: 2500, currency: null },
          maintenance: { amount: 200, currency: null },
        },
      },
    };
    render(
      <SavedList initialHomes={[noCurrency]} remove={vi.fn()} undo={vi.fn()} />,
    );

    expect(screen.getAllByText("Mantenimiento").length).toBeGreaterThanOrEqual(
      1,
    );
    expect(
      screen.getAllByText("200 (moneda no indicada)").length,
    ).toBeGreaterThanOrEqual(1);
  });
});

describe("the price line on the saved list", () => {
  const line =
    "El alquiler bajó S/ 200 desde que lo guardaste: de S/ 2,700 a S/ 2,500";
  const changed: SavedHomeView = {
    ...liveHome,
    priceWhenSaved: { amount: 2700, currency: "PEN" },
  };

  it("gives the difference and both rents, not the monthly cost", () => {
    render(
      <SavedList initialHomes={[changed]} remove={vi.fn()} undo={vi.fn()} />,
    );

    screen.getByText("S/ 2,700");
    screen.getByText(line);
  });

  it("says nothing when the price did not change", () => {
    render(
      <SavedList initialHomes={[liveHome]} remove={vi.fn()} undo={vi.fn()} />,
    );

    expect(screen.queryByText(/desde que lo guardaste/)).toBeNull();
  });

  it("starts the comparison again after an undo", async () => {
    render(
      <SavedList
        initialHomes={[changed]}
        remove={vi.fn().mockResolvedValue("removed")}
        undo={vi.fn().mockResolvedValue("saved")}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /^Quitar/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Deshacer" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /^Quitar/ })).toBeTruthy(),
    );
    expect(screen.queryByText(/desde que lo guardaste/)).toBeNull();
  });
});
