import {
  cleanup,
  fireEvent,
  render,
  screen,
  act,
  within,
} from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { PhotoGrid, TilePhoto } from "./photo-gallery";
import type { Gallery } from "./photo-viewer";

function gallery(count: number, extra: Partial<Gallery> = {}): Gallery {
  return {
    id: "extracto/home1",
    district: "Lince",
    home: "aviso 1, Lince",
    addresses: Array.from(
      { length: count },
      (_, index) => `/fotos/home1/${String(index).padStart(16, "0")}`,
    ),
    url: "https://example.com/aviso",
    ...extra,
  };
}

function openDetails(shown: Gallery) {
  render(
    <details>
      <summary>Ver detalles</summary>
      <PhotoGrid gallery={shown} />
    </details>,
  );
  expect(screen.queryByRole("img")).toBeNull();
  const details = screen.getByRole("group") as HTMLDetailsElement;
  act(() => {
    details.open = true;
    fireEvent(details, new Event("toggle"));
  });
}

const open = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const position = () => screen.getByRole("status").textContent;
const press = (key: string) =>
  fireEvent.keyDown(screen.getByRole("dialog"), { key });

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});

afterEach(cleanup);

describe("the photos in the details", () => {
  it("shows every photo in order, named, once the details open", () => {
    openDetails(gallery(3));

    expect(
      screen.getAllByRole("img").map((image) => image.getAttribute("alt")),
    ).toEqual(
      [1, 2, 3].map((number) => `Foto ${number} de 3 del aviso 1, Lince`),
    );
  });

  it("moves with the keyboard and the buttons, then goes back", () => {
    openDetails(gallery(3));
    const opener = screen.getByRole("button", {
      name: "Ver la foto 2 de 3 del aviso 1, Lince",
    });

    fireEvent.click(opener);
    expect(position()).toBe("Foto 2 de 3");
    press("ArrowRight");
    press("ArrowRight");
    expect(position()).toBe("Foto 3 de 3");
    press("Home");
    expect(position()).toBe("Foto 1 de 3");
    press("End");
    open("Foto anterior");
    expect(position()).toBe("Foto 2 de 3");

    open("Cerrar");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("follows a swipe", () => {
    vi.useFakeTimers();
    openDetails(gallery(3));
    open("Ver la foto 1 de 3 del aviso 1, Lince");
    const track = screen.getByRole("group", { name: "Fotos del depa" });
    Object.defineProperties(track, {
      clientWidth: { value: 390 },
      scrollLeft: { value: 780 },
    });

    fireEvent.scroll(track);
    act(() => vi.runAllTimers());

    expect(position()).toBe("Foto 3 de 3");
    vi.useRealTimers();
  });

  it("has no controls to move for one photo", () => {
    openDetails(gallery(1));
    open("Ver la foto 1 de 1 del aviso 1, Lince");

    expect(position()).toBe("Foto 1 de 1");
    expect(screen.queryByRole("button", { name: "Foto siguiente" })).toBeNull();
    expect(screen.queryByText(/^Fotos:/)).toBeNull();
  });

  it("names the site that asked, next to the advert", () => {
    openDetails(gallery(2, { site: "Portal de Prueba" }));
    open("Ver la foto 1 de 2 del aviso 1, Lince");

    expect(screen.getAllByText("Fotos: Portal de Prueba")).toHaveLength(2);
    expect(
      screen.getByRole("dialog").querySelector("a")!.getAttribute("href"),
    ).toBe("https://example.com/aviso");
  });

  it("puts the tile where a photo fails, and lets the viewer retry", () => {
    openDetails(gallery(2));
    const [, second] = screen.getAllByRole("img");
    fireEvent.error(second!);
    expect(screen.getAllByRole("img")).toHaveLength(1);

    open("Ver la foto 2 de 2 del aviso 1, Lince");
    const shown = () =>
      screen.getByRole("img", { name: "Foto 1 de 2 del aviso 1, Lince" });
    const inViewer = () =>
      screen.getByRole("dialog").querySelectorAll("img[alt^='Foto 1']");
    fireEvent.error(inViewer()[0]!);
    expect(screen.getByText("No pudimos cargar esta foto.")).toBeDefined();
    open("Foto anterior");
    expect(position()).toBe("Foto 1 de 2");
    open("Reintentar");
    expect(inViewer()).toHaveLength(1);
    expect(shown).toBeDefined();
  });
});

describe("the adverts in the viewer", () => {
  it("lists them instead of the single link", () => {
    const adverts = ["uno", "dos"].map((name) => ({
      site: `${name}.example`,
      url: `https://${name}.example/aviso`,
    }));
    openDetails(gallery(2, { site: "uno.example", adverts }));

    open("Ver la foto 1 de 2 del aviso 1, Lince");
    const viewer = within(screen.getByRole("dialog"));

    expect(viewer.getByText("Publicado en 2 avisos")).toBeDefined();
    expect(
      viewer.getAllByRole("link").map((link) => link.getAttribute("href")),
    ).toEqual(adverts.map(({ url }) => url));
  });
});

describe("how the viewer moves and loads", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(HTMLElement.prototype, "scrollTo");
  });

  it.each([
    [false, "smooth"],
    [true, "instant"],
  ])("with the media queries at %s", (matches, behavior) => {
    const scrollTo = vi.fn();
    HTMLElement.prototype.scrollTo = scrollTo;
    vi.stubGlobal("matchMedia", () => ({ matches }));
    openDetails(gallery(3));
    open("Ver la foto 1 de 3 del aviso 1, Lince");

    press("ArrowRight");

    expect(scrollTo).toHaveBeenLastCalledWith(
      expect.objectContaining({ behavior }),
    );
    const photo = screen.getByRole("dialog").querySelector("img[alt^='Foto']")!;
    expect(photo.getAttribute("src")!.endsWith("/960")).toBe(matches);
  });

  it("leaves the browser's back shortcut alone", () => {
    openDetails(gallery(3));
    open("Ver la foto 2 de 3 del aviso 1, Lince");

    fireEvent.keyDown(screen.getByRole("dialog"), {
      key: "ArrowLeft",
      altKey: true,
    });

    expect(position()).toBe("Foto 2 de 3");
  });
});

describe("the photo in the tile", () => {
  it.each([
    [1, "Ver la foto del aviso 1, Lince"],
    [12, "Ver las 12 fotos del aviso 1, Lince"],
  ])("opens %i photos at the first", (count, name) => {
    render(<TilePhoto gallery={gallery(count)} />);

    open(name);

    expect(position()).toBe(`Foto 1 de ${count}`);
  });
});
