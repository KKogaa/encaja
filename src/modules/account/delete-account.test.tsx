import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DeleteAccount } from "./delete-account";

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

describe("DeleteAccount", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.localStorage.setItem("encaja:needs:v1", "{}");
    window.localStorage.setItem("encaja:listings:v1", "[]");
    window.localStorage.setItem("encaja:saved-homes:v1", "[]");
  });

  it("deletes nothing until the renter confirms", () => {
    const deleteAccount = vi.fn(async () => {});
    render(<DeleteAccount deleteAccount={deleteAccount} />);
    click("Eliminar mi cuenta");
    click("Cancelar");

    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it("deletes once confirmed, also what this browser kept", async () => {
    const deleteAccount = vi.fn(async () => {});
    render(<DeleteAccount deleteAccount={deleteAccount} />);
    click("Eliminar mi cuenta");
    click("Sí, eliminar");

    expect(await screen.findByRole("status")).toBeDefined();
    expect(deleteAccount).toHaveBeenCalledOnce();
    expect(window.localStorage.length).toBe(0);
  });

  it("says it is deleting and takes no other answer meanwhile", () => {
    render(<DeleteAccount deleteAccount={() => new Promise<void>(() => {})} />);
    click("Eliminar mi cuenta");
    click("Sí, eliminar");

    const busy = screen.getByRole("button", { name: "Eliminando…" });
    const cancel = screen.getByRole("button", { name: "Cancelar" });
    expect(busy.hasAttribute("disabled")).toBe(true);
    expect(cancel.hasAttribute("disabled")).toBe(true);
  });

  it("says when it could not finish", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const deleteAccount = vi.fn(async () => {
      throw new Error("down");
    });
    render(<DeleteAccount deleteAccount={deleteAccount} />);
    click("Eliminar mi cuenta");
    click("Sí, eliminar");

    expect((await screen.findByRole("alert")).textContent).toContain(
      "No pudimos",
    );
    expect(window.localStorage.length).toBe(3);
  });
});
