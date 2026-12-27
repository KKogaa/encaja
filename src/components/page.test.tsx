import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Card } from "./card";
import { Page, PageTitle } from "./page";

describe("page", () => {
  it("holds one title and its cards in the main region", () => {
    render(
      <Page title={<PageTitle>Tus avisos</PageTitle>}>
        <Card>Lince</Card>
      </Page>,
    );
    expect(screen.getByRole("main").textContent).toContain("Lince");
    screen.getByRole("heading", { level: 1, name: "Tus avisos" });
  });

  it("puts the title, its sentence and its action on the band, not the cards", () => {
    const { container } = render(
      <Page
        title={<PageTitle>Compara</PageTitle>}
        intro="Hasta cuatro."
        action={<button type="button">Agregar</button>}
      >
        <Card>Lince</Card>
      </Page>,
    );

    expect(container.querySelector(".on-band")?.textContent).toBe(
      "ComparaHasta cuatro.Agregar",
    );
  });
});
