import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { matchProjects } from "./project-matches";
import { Projects, ProjectsHere } from "./project-section";

const needs = {
  operation: "buy" as const,
  budget: {
    maxTotal: 150000,
    currency: "USD" as const,
    priority: "must" as const,
  },
  districts: { slugs: ["lince"], priority: "must" as const },
};

const list = matchProjects({
  needs,
  projects: [
    {
      id: "extracto-projects/projects.invalid:1",
      url: "https://projects.invalid/1",
      sharedBy: "Proyectos inventados",
      lastSeenAt: new Date(),
      facts: {
        priceFrom: { amount: 128000, currency: "USD" },
        areaM2: null,
        bedrooms: { min: 1, max: 3 },
        district: "Lince",
        stage: "planning",
      },
    },
  ],
  districts: [{ slug: "lince", name: "Lince" }],
  rate: null,
});

describe("Proyectos nuevos", () => {
  it("shows a from price and ranges, apart from any ranking", () => {
    const { container } = render(
      <Projects selection={{ status: "read", ...list }} />,
    );
    const text = container.textContent;
    expect(screen.getByRole("heading", { name: "Proyectos nuevos" }));
    expect(screen.getByText("Proyecto"));
    expect(text).toContain("desde US$ 128,000");
    expect(text).toContain("En planos");
    expect(text).toContain("Áreano indicado");
    expect(text).toContain("Dormitorios1 a 3");
    expect(text).toContain("Preguntas para la inmobiliaria");
    expect(text).not.toContain("al mes");
  });

  it("says when the projects can't be loaded", async () => {
    render(
      <ProjectsHere
        needs={needs}
        selectProjects={async () => {
          throw new Error("down");
        }}
      />,
    );
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "No pudimos cargarlos. Vuelve a intentarlo más tarde.",
    );
  });

  it("adds nothing while the source is off", () => {
    const { container } = render(<Projects selection={{ status: "off" }} />);
    expect(container.textContent).toBe("");
  });
});
