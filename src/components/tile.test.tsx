import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Tile, TileArt, colourways, type Motif } from "./tile";

function draw(id: string, grid?: "2x2" | "4x2") {
  const { container } = render(<Tile id={id} grid={grid} />);
  return container.querySelector("svg")!;
}

const ids = Array.from({ length: 500 }, (_, index) => `listing-${index}`);

describe("Tile", () => {
  it("gives the same id the same tile", () => {
    expect(draw("listing-a").outerHTML).toBe(draw("listing-a").outerHTML);
  });

  it("keeps the tile of an id across releases", () => {
    const svg = draw("listing-a");
    expect(
      svg.querySelector("rect")?.getAttribute("fill"),
    ).toMatchInlineSnapshot(`"#e2a82e"`);
    expect(svg.querySelector("path")?.getAttribute("d")).toMatchInlineSnapshot(
      `"M0 0H50A50 50 0 0 1 0 50Z"`,
    );
  });

  it("reaches all 5 motifs in all 6 colourways", () => {
    const tiles = new Set(ids.map((id) => draw(id).innerHTML));
    expect(tiles.size).toBe(30);
  });

  it.each([
    ["2x2", "0 0 200 200", 4],
    ["4x2", "0 0 400 200", 8],
  ] as const)("fills %s without stretching", (grid, viewBox, tiles) => {
    const svg = draw("listing-a", grid);
    expect(svg.getAttribute("viewBox")).toBe(viewBox);
    expect(svg.getAttribute("preserveAspectRatio")).toBe("xMidYMid slice");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.querySelectorAll(":scope > g")).toHaveLength(tiles);
  });
});

describe("TileArt", () => {
  it.each<[Motif, number, number]>([
    ["petal", 2, 1],
    ["rings", 3, 1],
    ["diamond", 1, 3],
    ["star", 3, 0],
    ["cross", 4, 1],
  ])("draws %s in four turned quarters", (motif, shapes, center) => {
    const { container } = render(
      <svg>
        <TileArt motif={motif} colors={colourways[0]} />
      </svg>,
    );
    const svg = container.querySelector("svg")!;
    const ground = svg.querySelector("rect")!;
    expect(ground.getAttribute("x")).toBe("-.4");
    expect(ground.getAttribute("width")).toBe("100.8");
    const quarters = [...svg.querySelectorAll(":scope > g")];
    expect(quarters.map((g) => g.getAttribute("transform"))).toEqual(
      [0, 90, 180, 270].map((turn) => `rotate(${turn} 50 50)`),
    );
    const paths = [...quarters[0]!.children];
    expect(paths).toHaveLength(shapes);
    paths.forEach((path) => {
      expect(path.getAttribute("stroke")).toBe(path.getAttribute("fill"));
      expect(path.getAttribute("stroke-width")).toBe(".8");
    });
    expect(svg.querySelectorAll(":scope > path, :scope > circle")).toHaveLength(
      center,
    );
  });
});
