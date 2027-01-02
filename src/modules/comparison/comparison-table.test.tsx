import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Advert } from "@/modules/listings/schema";
import type { Needs } from "@/modules/needs/schema";
import type { SharedHome } from "@/modules/shortlist/schema";
import { compareHomes } from "./compare-homes";
import { ComparisonTable } from "./comparison-table";

const needs: Needs = {
  budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};
const adverts: Advert[] = [
  { site: "uno.example", url: "https://uno.example/1" },
  { site: "dos.example", url: "https://dos.example/2" },
];

function home(position: number): SharedHome {
  const url = `https://inventado.example/${position}`;
  return {
    id: `invented/${position}`,
    facts: {
      ...nothingStated,
      rent: { amount: 2000, currency: "PEN" },
      district: "Lince",
    },
    source: position === 0 ? { url, adverts } : { url },
    sharedBy: "Fuente inventada",
  };
}

function compare(count: number) {
  const listings = Array.from({ length: count }, (_, n) => home(n));
  const compared = compareHomes(
    {
      needs,
      listings,
      districts: [{ slug: "lince", name: "Lince" }],
      rate: null,
    },
    listings.map(({ id }) => id!),
  );
  render(<ComparisonTable compared={compared} />);
}

describe("the adverts in a comparison", () => {
  it("lists the sites in the column of the home that has several", () => {
    compare(2);

    screen.getByText("2 avisos");
    expect(screen.getByRole("link", { name: /^uno\.example/ })).toBeDefined();
    expect(
      screen.getAllByRole("link", { name: "Ver aviso original" }),
    ).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /avisos/ })).toBeNull();
  });

  it("opens the list under four homes from its button", () => {
    compare(4);
    const button = screen.getByRole("button", { name: /^2 avisos/ });

    fireEvent.click(button);

    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getAllByRole("link", { name: /^dos\.example/ })).toHaveLength(
      2,
    );

    fireEvent.click(button);

    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getAllByRole("link", { name: /^dos\.example/ })).toHaveLength(
      1,
    );
  });
});
