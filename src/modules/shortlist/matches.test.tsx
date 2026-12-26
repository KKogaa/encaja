import { act, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Facts, Listing } from "@/modules/listings/schema";
import type { Needs } from "@/modules/needs/schema";
import { Matches, type Explain } from "./matches";
import { rankListings } from "./rank-listings";
import type { Importance } from "./schema";

const must = { priority: "must" } as const;
const nice = { priority: "nice" } as const;
const needs: Needs = {
  budget: { maxMonthly: 3000, currency: "PEN", ...must },
  districts: { slugs: ["lince"], ...must },
  bedrooms: { min: 2, ...must },
  petsAllowed: must,
  balcony: nice,
};
const complete: Partial<Facts> = { petsAllowed: true, balcony: true };

function home(id: string, facts: Partial<Facts>): Listing & { id: string } {
  return {
    id,
    facts: {
      ...nothingStated,
      rent: { amount: 1800, currency: "PEN" },
      maintenance: "included",
      bedrooms: 2,
      district: "Lince",
      ...facts,
    },
    providedByRenter: [],
    source: { kind: "pasted", permission: "none", url: null },
  };
}

const best = home("best", complete);
const withoutBalcony = home("without-balcony", {
  petsAllowed: true,
  balcony: false,
});
const toConfirm = home("to-confirm", { balcony: true });

function show(
  listings: Listing[],
  explain: Explain,
  openReasons: boolean | undefined = true,
) {
  const { result } = rankListings({
    needs,
    listings,
    districts: [{ slug: "lince", name: "Lince" }],
    rate: null,
  });
  if (result.status !== "ranked") throw new Error(result.status);
  render(
    <Matches
      matches={result.matches}
      currency="PEN"
      explain={explain}
      openReasons={openReasons}
    />,
  );
}

function cards() {
  return within(screen.getAllByRole("list")[0]!)
    .getAllByRole("heading", { level: 2 })
    .map((heading) => heading.closest("li")!);
}

function openTexts(card: HTMLElement) {
  const hidden = card.querySelector("details")!;
  return [...card.querySelectorAll("h3, h3 + ul > li")]
    .filter((element) => !hidden.contains(element))
    .map(({ textContent }) => textContent);
}

const never: Explain = () => new Promise(() => {});

describe("homes with open reasons", () => {
  it("shows why each home is there and in that place, at most three reasons", () => {
    show([best, withoutBalcony, toConfirm], never);

    const [first, second, third] = cards();
    expect(first!.textContent).toContain(
      "Es el único de la lista que cumple todo lo que pediste.",
    );
    expect(openTexts(first!)).toHaveLength(4);
    expect(openTexts(first!)[0]).toBe("Por qué encaja");
    expect(second!.textContent).toContain(
      "Cumple lo obligatorio, pero no tiene balcón.",
    );
    expect(openTexts(second!)).toContain("Lo que cedes");
    expect(openTexts(second!)).not.toContain("Por confirmar");
    expect(third!.textContent).toContain(
      "Va al final: falta confirmar si acepta mascotas.",
    );
    expect(openTexts(third!)[0]).toBe("Por confirmar");
    expect(openTexts(third!)).not.toContain("Lo que cedes");
  });

  it("keeps the other reasons in the details", () => {
    show([best], never);

    const details = cards()[0]!.querySelector("details")!;
    const others = within(details).getByRole("heading", {
      name: "Más razones",
      hidden: true,
    });
    expect(others.nextElementSibling?.children).toHaveLength(2);
  });

  it("gives no place to the only home", () => {
    show([best], never);

    expect(screen.queryByText(/Es el único de la lista/)).toBeNull();
    expect(openTexts(cards()[0]!)).toContain("Por qué encaja");
  });

  it("puts the main reason first when the order arrives", async () => {
    let answer: (homes: Importance[]) => void = () => {};
    show([best], () => new Promise((resolve) => (answer = resolve)));
    const before = openTexts(cards()[0]!);

    await act(async () =>
      answer([{ rank: 1, tradeoffs: [], reasons: ["balcony"] }]),
    );

    const after = openTexts(cards()[0]!);
    expect(before[1]).not.toBe("Tiene balcón");
    expect(after[1]).toBe("Tiene balcón");
    expect(after).toHaveLength(before.length);
  });

  it("keeps everything on screen when the order fails", async () => {
    const explain = vi.fn<Explain>().mockRejectedValue(new Error("failed"));
    show([best, toConfirm], explain);
    const before = cards().map(({ textContent }) => textContent);

    await act(async () => {});

    expect(explain).toHaveBeenCalledOnce();
    expect(cards().map(({ textContent }) => textContent)).toEqual(before);
    expect(before.join()).not.toContain("…");
  });
});

it("shows only the main reason without open reasons", async () => {
  show([best, toConfirm], async () => [], false);
  await act(async () => {});

  expect(cards().flatMap(openTexts)).toEqual([]);
  expect(screen.queryByText(/Es el único de la lista|Va al final/)).toBeNull();
  expect(screen.queryByText("Más razones")).toBeNull();
});
