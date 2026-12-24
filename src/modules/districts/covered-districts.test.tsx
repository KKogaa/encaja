import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CoveredDistricts } from "./covered-districts";

describe("CoveredDistricts", () => {
  it("shows the districts returned by the API", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({
        districts: [{ slug: "miraflores", name: "Miraflores" }],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<CoveredDistricts />);
    expect((await screen.findByRole("listitem")).textContent).toBe(
      "Miraflores",
    );
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/districts");
  });

  it("says it is loading until the API answers", () => {
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(new Promise(() => {})));
    render(<CoveredDistricts />);
    expect(screen.getByRole("status").textContent).toBe("Cargando distritos…");
  });

  it.each([
    ["the API fails", new Response(null, { status: 500 })],
    [
      "the response has another shape",
      Response.json({ districts: [{ slug: 1 }] }),
    ],
  ])("shows an error when %s", async (_case, response) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
    render(<CoveredDistricts />);
    expect((await screen.findByRole("alert")).textContent).toContain(
      "No pudimos cargar",
    );
  });
});
