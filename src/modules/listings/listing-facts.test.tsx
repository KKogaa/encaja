import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { labelWithAdverts, SourceLinks } from "./listing-facts";
import type { Advert } from "./schema";

const url = "https://uno.example/aviso/1";

function advert(site: string, amount?: number): Advert {
  return {
    site,
    url: `https://${site}/aviso`,
    ...(amount && { price: { amount, currency: "PEN" } }),
  };
}

const links = () => screen.getAllByRole("link").map((a) => a.textContent);

describe("the links of a shared home", () => {
  it("shows the single link for one advert or a failed read", () => {
    render(<SourceLinks source={{ url }} />);

    expect(links()).toEqual(["Ver aviso original"]);
    expect(screen.queryByText(/Publicado en/)).toBeNull();
  });

  it("shows nothing where the link is hidden", () => {
    const { container } = render(<SourceLinks source={{ url: null }} />);

    expect(container.innerHTML).toBe("");
  });

  it("lists each site and no rent when the rents are equal", () => {
    const adverts = [advert("uno.example"), advert("dos.example")];

    render(<SourceLinks source={{ url, adverts }} />);

    expect(screen.getByRole("heading").textContent).toBe(
      "Publicado en 2 avisos",
    );
    expect(links()).toEqual([
      "uno.example, aviso 1 de 2, en otra pestaña",
      "dos.example, aviso 2 de 2, en otra pestaña",
    ]);
    expect(screen.queryByText(/cambia según/)).toBeNull();
    expect(screen.getAllByRole("link")[1]?.getAttribute("href")).toBe(
      "https://dos.example/aviso",
    );
  });

  it.each([
    [false, "El alquiler cambia según el aviso."],
    [true, "El precio cambia según el aviso."],
  ])("gives each amount when they differ, sale %s", (sale, note) => {
    const adverts = [advert("uno.example", 2000), advert("uno.example", 2100)];
    adverts[1]!.url += "/2";

    render(<SourceLinks source={{ url, adverts }} sale={sale} />);

    screen.getByText(note);
    expect(links().map((text) => text?.match(/S\/.*$/)?.[0])).toEqual([
      "S/ 2,000",
      "S/ 2,100",
    ]);
  });

  it("counts the adverts in the button that opens a card", () => {
    const adverts = [advert("uno.example"), advert("dos.example")];

    expect(labelWithAdverts("Ver detalles")).toBe("Ver detalles");
    expect(labelWithAdverts("Ver detalles", adverts)).toBe(
      "Ver detalles y 2 avisos",
    );
    expect(labelWithAdverts("Ver detalles y 12 fotos", adverts)).toBe(
      "Ver detalles, 12 fotos y 2 avisos",
    );
  });
});
