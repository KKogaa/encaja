import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AddListing, type AccountListings } from "./add-listing";
import type { PastedReading } from "./reading";
import type { Listing } from "./schema";

const listing: Listing = {
  facts: {
    rent: { amount: 2500, currency: "PEN" },
    maintenance: null,
    areaM2: null,
    bedrooms: 2,
    district: "Miraflores",
  },
  source: {
    kind: "pasted",
    permission: "none",
    url: "https://portal.example/12",
  },
};
const read = vi.fn<(text: string) => Promise<PastedReading>>();

function open(account?: AccountListings) {
  return render(
    <AddListing account={account} reader={{ read, maxTextLength: 200 }} />,
  );
}

function box() {
  return screen.getByRole("textbox");
}

function click(name: string | RegExp) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function paste(text: string) {
  fireEvent.change(box(), { target: { value: text } });
  click("Continuar");
}

function facts() {
  return screen
    .getAllByRole("term")
    .map((term) => `${term.textContent}: ${term.nextSibling?.textContent}`);
}

function savedTitles() {
  return within(screen.getByRole("region", { name: "Tus avisos" }))
    .getAllByRole("listitem")
    .map((item) => item.querySelector("summary")?.textContent);
}

describe("AddListing", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    read.mockReset();
    read.mockResolvedValue({ status: "read", listing });
    window.localStorage.clear();
  });

  it("shows missing facts first, then the ones it read", async () => {
    open();
    paste("Depa en Miraflores");
    await screen.findByText("Revisa y guarda.");

    expect(facts()).toEqual([
      "Mantenimiento: no indicado",
      "Área: no indicado",
      "Alquiler al mes: S/ 2,500",
      "Dormitorios: 2",
      "Distrito: Miraflores",
    ]);
    expect(
      screen.getByRole("link", { name: "Ver aviso original" }),
    ).toHaveProperty("href", "https://portal.example/12");
  });

  it("says when a price has no currency", async () => {
    const rent = { amount: 2500, currency: null };
    read.mockResolvedValue({
      status: "read",
      listing: { ...listing, facts: { ...listing.facts, rent } },
    });
    open();
    paste("Depa a 2500");
    await screen.findByText("Revisa y guarda.");

    expect(facts()[0]).toBe("Alquiler al mes: 2,500 (moneda no indicada)");
  });

  it("saves in the browser without the text, and keeps it after a reload", async () => {
    const first = open();
    paste("Depa en Miraflores, llamar a Ana");
    await screen.findByText("Revisa y guarda.");
    expect(window.localStorage.length).toBe(0);
    click("Guardar");

    expect(screen.getByRole("status").textContent).toBe("Guardado.");
    expect(box()).toHaveProperty("value", "");
    expect(window.localStorage.getItem("encaja:listings:v1")).not.toContain(
      "Ana",
    );
    first.unmount();
    open();
    expect(savedTitles()).toEqual(["Miraflores · S/ 2,500"]);
  });

  it.each([
    ["link_only", "No abrimos enlaces"],
    ["sale", "aviso de venta"],
    ["not_a_rental", "no parece un aviso de alquiler"],
    ["no_facts", "falta el precio"],
  ] as const)(
    "explains %s, saves nothing and keeps the text",
    async (reason, message) => {
      read.mockResolvedValue({ status: "rejected", reason });
      open();
      paste("https://portal.example/12");

      expect((await screen.findByRole("alert")).textContent).toContain(message);
      expect(box()).toHaveProperty("value", "https://portal.example/12");
      expect(window.localStorage.length).toBe(0);
    },
  );

  it("says when it could not read", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    read.mockRejectedValue(new Error("down"));
    open();
    paste("Depa");

    expect((await screen.findByRole("alert")).textContent).toContain(
      "No pudimos leerlo",
    );
  });

  it("does not cut or send a text that is too long", () => {
    open();
    paste("a".repeat(201));

    expect(screen.getByRole("alert").textContent).toContain("muy largo");
    expect(read).not.toHaveBeenCalled();
  });

  it("goes back to the pasted text", async () => {
    open();
    paste("Depa en Miraflores");
    await screen.findByText("Revisa y guarda.");
    click("Cambiar el texto");

    expect(box()).toHaveProperty("value", "Depa en Miraflores");
  });

  it("saves in the account when signed in", async () => {
    const save = vi.fn(async () => {});
    open({ listings: [], save });
    paste("Depa en Miraflores");
    await screen.findByText("Revisa y guarda.");
    click("Guardar");

    expect(await screen.findByText("Guardado.")).toBeDefined();
    expect(save).toHaveBeenCalledExactlyOnceWith([listing]);
    expect(window.localStorage.length).toBe(0);
  });

  it("keeps the facts on screen when the account cannot save", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    open({ listings: [], save: vi.fn().mockRejectedValue(new Error("down")) });
    paste("Depa en Miraflores");
    await screen.findByText("Revisa y guarda.");
    click("Guardar");

    expect((await screen.findByRole("alert")).textContent).toContain(
      "No pudimos guardar",
    );
    expect(facts()).toHaveLength(5);
  });

  it("also moves a listing that another tab saved later", async () => {
    const store = (listings: Listing[]) =>
      window.localStorage.setItem(
        "encaja:listings:v1",
        JSON.stringify(listings),
      );
    const save = vi.fn(async () => {});
    store([listing]);
    open({ listings: [], save });
    store([listing, listing]);
    click(/Pasar a tu cuenta/);

    expect(await screen.findByText("Guardado.")).toBeDefined();
    expect(save).toHaveBeenCalledExactlyOnceWith([listing, listing]);
  });

  it("moves the browser's listings to the account when asked", async () => {
    window.localStorage.setItem(
      "encaja:listings:v1",
      JSON.stringify([listing]),
    );
    const save = vi.fn(async () => {});
    open({ listings: [], save });
    click(/Pasar a tu cuenta/);

    expect(await screen.findByText("Guardado.")).toBeDefined();
    expect(save).toHaveBeenCalledExactlyOnceWith([listing]);
    expect(window.localStorage.length).toBe(0);
    expect(
      screen.queryByRole("button", { name: /Pasar a tu cuenta/ }),
    ).toBeNull();
  });
});
