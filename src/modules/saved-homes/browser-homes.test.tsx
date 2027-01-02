import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BrowserOnlyNote, BrowserSavedList } from "./browser-saved-list";
import { MoveFromBrowser } from "./move-from-browser";
import { SaveButton, SaveOutcomeNote } from "./save-button";
import {
  BrowserSavedHomesProvider,
  SavedHomesProvider,
} from "./saved-homes-provider";
import { SavedList } from "./saved-list";
import type {
  BrowserHome,
  SavedSummary,
  SavedHomeView,
  UndoRemoveInput,
} from "./schema";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

const key = "encaja:saved-homes:v1";
const districts = [{ slug: "lince", name: "Lince" }];
const facts: SavedSummary = {
  kind: "room",
  district: "Lince",
  price: { amount: 1200, currency: "PEN" },
};

function kept(id: string, overrides: Partial<BrowserHome> = {}): BrowserHome {
  return {
    id,
    kind: "room",
    district: "lince",
    price: { amount: 1200, currency: "PEN" },
    savedAt: "2026-12-12T12:00:00.000Z",
    ...overrides,
  };
}

function keep(homes: BrowserHome[]) {
  window.localStorage.setItem(key, JSON.stringify(homes));
}

function stored(): BrowserHome[] {
  return JSON.parse(window.localStorage.getItem(key) ?? "[]");
}

function storedIds(): string[] {
  return stored().map(({ id }) => id);
}

function fifty(): BrowserHome[] {
  return Array.from({ length: 50 }, (_, index) => kept(`extracto/K${index}`));
}

function goneView({ id, kind, district, savedAt }: UndoRemoveInput) {
  return {
    status: "gone",
    id,
    storedIds: [id],
    kind,
    savedAt,
    districtSlug: district,
    districtName: "Lince",
  } satisfies SavedHomeView;
}

function blockWrites() {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
}

beforeEach(() => {
  window.localStorage.clear();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("saving while signed out", () => {
  function showButton(id = "extracto/H1", canSignIn = true) {
    render(
      <BrowserSavedHomesProvider districts={districts} canSignIn={canSignIn}>
        <SaveButton id={id} title="Habitación en Lince" home={facts} />
        <SaveOutcomeNote id={id} />
      </BrowserSavedHomesProvider>,
    );
    return screen.getByRole("button", { name: /Habitación en Lince/ });
  }

  it("keeps the home in this browser, says so, and undoes", () => {
    const button = showButton();
    fireEvent.click(button);

    expect(button.getAttribute("aria-pressed")).toBe("true");
    screen.getByText("Solo en este navegador.");
    expect(
      screen.getByRole("link", { name: "Ver guardados" }).getAttribute("href"),
    ).toBe("/guardados");
    expect(stored()).toEqual([
      {
        id: "extracto/H1",
        kind: "room",
        district: "lince",
        price: { amount: 1200, currency: "PEN" },
        savedAt: expect.any(String),
      },
    ]);

    fireEvent.click(button);
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByText("Solo en este navegador.")).toBeNull();
    expect(stored()).toEqual([]);
  });

  it("shows a home saved earlier, or in another tab, as saved", () => {
    const button = showButton();
    expect(button.getAttribute("aria-pressed")).toBe("false");

    keep([kept("extracto/H1")]);
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key }));
    });
    expect(button.getAttribute("aria-pressed")).toBe("true");
  });

  it("saves the 50th home and refuses the 51st", () => {
    keep(fifty().slice(1));
    const button = showButton();
    fireEvent.click(button);
    expect(storedIds()).toHaveLength(50);

    fireEvent.click(button);
    keep(fifty());
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key }));
    });
    fireEvent.click(button);
    screen.getByText(/Ya tienes 50 guardados, el máximo\./);
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(storedIds()).toEqual(fifty().map(({ id }) => id));
  });

  it("says when the browser can't keep it", () => {
    blockWrites();
    const button = showButton();
    fireEvent.click(button);

    screen.getByText(
      "Tu navegador no deja guardar avisos. Ingresa para guardarlos en tu cuenta.",
    );
    expect(button.getAttribute("aria-pressed")).toBe("false");
  });

  it("doesn't ask to sign in while accounts are off", () => {
    blockWrites();
    fireEvent.click(showButton("extracto/H1", false));

    screen.getByText("Tu navegador no deja guardar avisos.");
  });

  it("says when the browser's storage can't be read", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });
    fireEvent.click(showButton());
    screen.getByText(/Tu navegador no deja guardar avisos\./);
  });

  it("never overwrites a copy it can't understand", () => {
    window.localStorage.setItem(key, "not json");
    fireEvent.click(showButton());

    screen.getByText(/Tu navegador no deja guardar avisos\./);
    expect(window.localStorage.getItem(key)).toBe("not json");
  });
});

describe("/guardados while signed out", () => {
  function showList(read: (homes: BrowserHome[]) => Promise<SavedHomeView[]>) {
    render(
      <>
        <BrowserOnlyNote canSignIn />
        <BrowserSavedList read={read} districts={districts} canSignIn />
      </>,
    );
  }

  it("reads the homes with the price they were saved at, and says where they are", async () => {
    keep([kept("extracto/G1")]);
    const read = vi.fn(async (homes: BrowserHome[]) => homes.map(goneView));
    showList(read);

    await screen.findByText("Habitación en Lince");
    screen.getByText(
      "Están solo en este navegador: si borras sus datos, se pierden. Ingresa y pasan a tu cuenta.",
    );
    expect(read).toHaveBeenCalledWith([
      {
        id: "extracto/G1",
        kind: "room",
        district: "lince",
        price: { amount: 1200, currency: "PEN" },
        savedAt: "2026-12-12T12:00:00.000Z",
      },
    ]);
  });

  it("shows the empty state without asking the server", async () => {
    const read = vi.fn();
    showList(read);

    await screen.findByText(/Aún no tienes guardados/);
    expect(screen.queryByText(/Están solo en este navegador/)).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it("removes every code of a joined home, and restores it", async () => {
    keep([kept("extracto/NEW"), kept("extracto/OLD")]);
    showList(async ([home]) => [
      { ...goneView(home!), storedIds: ["extracto/NEW", "extracto/OLD"] },
    ]);

    fireEvent.click(
      await screen.findByRole("button", { name: "Quitar Habitación en Lince" }),
    );
    const undo = await screen.findByRole("button", { name: "Deshacer" });
    expect(stored()).toEqual([]);

    fireEvent.click(undo);
    await waitFor(() => expect(storedIds()).toEqual(["extracto/NEW"]));
  });

  it("keeps the card when the browser can't remove it", async () => {
    keep([kept("extracto/G1")]);
    blockWrites();
    showList(async (homes) => homes.map(goneView));

    fireEvent.click(
      await screen.findByRole("button", { name: "Quitar Habitación en Lince" }),
    );
    await screen.findByText("No se pudo quitar. Intenta de nuevo.");
    screen.getByText("Habitación en Lince");
  });

  it("keeps the homes on screen when the read fails, and tries again", async () => {
    keep([kept("extracto/G1")]);
    const read = vi
      .fn(async (homes: UndoRemoveInput[]) => homes.map(goneView))
      .mockRejectedValueOnce(new Error("down"));
    showList(read);

    await screen.findByText(
      "No pudimos cargar 1 de tus guardados. No se han borrado.",
    );
    screen.getByText("Habitación en Lince");

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    await screen.findByText("Ya no está publicado en encaja");
  });

  it("says when the copy can't be read, and leaves it alone", async () => {
    window.localStorage.setItem(key, "not json");
    showList(vi.fn());

    await screen.findByText(
      /No pudimos leer los guardados de este navegador\. No los hemos borrado\./,
    );
    expect(window.localStorage.getItem(key)).toBe("not json");
  });
});

describe("moving to the account after signing in", () => {
  it("moves once from a page with cards and marks the homes as saved", async () => {
    keep([kept("extracto/H1")]);
    const move = vi.fn(async (homes: UndoRemoveInput[]) => ({
      handledIds: homes.map(({ id }) => id),
    }));
    const page = (
      <SavedHomesProvider
        initialIds={[]}
        save={vi.fn()}
        remove={vi.fn()}
        move={move}
      >
        <SaveButton id="extracto/H1" title="Depa en Lince" home={facts} />
      </SavedHomesProvider>
    );
    const { rerender, unmount } = render(page);

    await screen.findByRole("button", { name: "Guardado: Depa en Lince" });
    rerender(page);
    unmount();
    render(page);

    expect(move).toHaveBeenCalledOnce();
    expect(stored()).toEqual([]);
  });

  it("asks nothing of the server when the browser has no homes", async () => {
    const move = vi.fn();
    render(
      <MoveFromBrowser move={move} isAccountEmpty>
        <p>Lista</p>
      </MoveFromBrowser>,
    );
    await screen.findByText("Lista");
    expect(move).not.toHaveBeenCalled();
  });

  it("waits for the move instead of calling the account empty", async () => {
    keep([kept("extracto/H1")]);
    let finish!: (result: { handledIds: string[] }) => void;
    render(
      <MoveFromBrowser
        move={() => new Promise((resolve) => (finish = resolve))}
        isAccountEmpty
      >
        <p>Aún no tienes guardados</p>
      </MoveFromBrowser>,
    );
    screen.getByText("Cargando tus guardados…");
    expect(screen.queryByText("Aún no tienes guardados")).toBeNull();

    await act(async () => finish({ handledIds: ["extracto/H1"] }));
    expect(stored()).toEqual([]);
  });

  it("keeps what didn't fit in the browser and says how many", async () => {
    keep(["A", "B", "C"].map((code) => kept(`extracto/${code}`)));
    render(
      <MoveFromBrowser
        move={async () => ({ handledIds: ["extracto/A"] })}
        isAccountEmpty={false}
      >
        <p>Lista</p>
      </MoveFromBrowser>,
    );

    await screen.findByText(
      "2 guardados siguen solo en este navegador: tu cuenta ya tiene 50, el máximo. Quita alguno y pasarán a tu cuenta la próxima vez que entres a esta página.",
    );
    expect(storedIds()).toEqual(["extracto/B", "extracto/C"]);
  });

  it("says when the copy can't be read, and sends nothing", async () => {
    window.localStorage.setItem(key, "not json");
    const move = vi.fn();
    render(
      <MoveFromBrowser move={move} isAccountEmpty>
        <p>Lista</p>
      </MoveFromBrowser>,
    );

    await screen.findByText(
      "No pudimos leer los guardados de este navegador. No los hemos borrado.",
    );
    screen.getByText("Lista");
    expect(move).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(key)).toBe("not json");
  });

  it("keeps everything after a lost reply, and sends it again", async () => {
    keep([kept("extracto/H1")]);
    const move = vi
      .fn(async () => ({ handledIds: ["extracto/H1"] }))
      .mockRejectedValueOnce(new Error("lost"));
    render(
      <MoveFromBrowser move={move} isAccountEmpty={false}>
        <p>Lista</p>
      </MoveFromBrowser>,
    );

    await screen.findByText(
      "No pudimos pasar 1 guardado a tu cuenta. Sigue en este navegador.",
    );
    expect(storedIds()).toEqual(["extracto/H1"]);

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(stored()).toEqual([]));
    expect(screen.queryByText(/No pudimos pasar/)).toBeNull();
  });

  it("doesn't bring back a home removed from the account", async () => {
    keep([kept("extracto/OLD"), kept("extracto/OTHER")]);
    render(
      <SavedList
        initialHomes={[
          { ...goneView(kept("extracto/NEW")), storedIds: ["extracto/OLD"] },
        ]}
        remove={async () => "removed"}
        undo={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Quitar Habitación en Lince" }),
    );
    await screen.findByRole("button", { name: "Deshacer" });
    await waitFor(() => expect(storedIds()).toEqual(["extracto/OTHER"]));
  });

  it("shows homes that arrive from the move in date order", () => {
    const older = { ...goneView(kept("extracto/A")), districtName: "Older" };
    const newer = {
      ...goneView(kept("extracto/B", { savedAt: "2026-12-20T12:00:00.000Z" })),
      districtName: "Newer",
    };
    const handlers = { remove: vi.fn(), undo: vi.fn() };
    const { rerender } = render(
      <SavedList initialHomes={[newer]} {...handlers} />,
    );
    rerender(<SavedList initialHomes={[newer, older]} {...handlers} />);

    expect(
      screen
        .getAllByRole("button", { name: /^Quitar/ })
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(["Quitar Habitación en Newer", "Quitar Habitación en Older"]);
  });
});
