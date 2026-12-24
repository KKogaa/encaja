import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Card } from "./card";
import { Page, PageTitle } from "./page";

describe("page", () => {
  it("holds one title and its cards in the main region", () => {
    render(
      <Page>
        <PageTitle>Tus avisos</PageTitle>
        <Card>Lince</Card>
      </Page>,
    );
    expect(screen.getByRole("main").textContent).toContain("Lince");
    screen.getByRole("heading", { level: 1, name: "Tus avisos" });
  });
});
