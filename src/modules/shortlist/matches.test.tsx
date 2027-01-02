import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { photoRules } from "@/modules/extracto-homes/config";
import { nothingStated } from "@/modules/listings/correct-facts";
import type { Facts, Listing } from "@/modules/listings/schema";
import type { Needs } from "@/modules/needs/schema";
import nextConfig from "../../../next.config";
import { matchConfig } from "./match-config";
import { Matches, type Explain } from "./matches";
import { rankListings } from "./rank-listings";
import type { Importance, RankedListing, SharedHome } from "./schema";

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
      homeKind: "whole_home",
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
  listings: RankedListing[],
  explain: Explain,
  openReasons: boolean | undefined = true,
  wanted: Needs = needs,
) {
  const { result } = rankListings({
    needs: wanted,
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

describe("more homes than five", () => {
  const many = (count: number) =>
    Array.from({ length: count }, (_, n) =>
      home(`home-${n}`, {
        ...complete,
        rent: { amount: 1000 + n, currency: "PEN" },
      }),
    );

  function list(listings: RankedListing[]) {
    const { result } = rankListings(
      {
        needs,
        listings,
        districts: [{ slug: "lince", name: "Lince" }],
        rate: null,
      },
      undefined,
      20,
    );
    if (result.status !== "ranked") throw new Error(result.status);
    return result.matches;
  }

  function view(
    count: number,
    explain: Explain = never,
    paid = false,
    openReasons = true,
  ) {
    return (
      <Matches
        matches={list(many(count))}
        currency="PEN"
        explain={explain}
        openReasons={openReasons}
        paid={paid}
      />
    );
  }

  const rentsShown = () =>
    cards().map(
      (card) => card.textContent!.match(/S\/ 1,0\d\d/)?.[0] ?? "none",
    );
  const rents = (count: number) =>
    Array.from(
      { length: count },
      (_, n) => `S/ 1,${String(n).padStart(3, "0")}`,
    );
  const more = (rest: number) =>
    screen.getByRole("button", { name: `Ver ${rest} más` });

  it("shows five, then the rest in order when asked", () => {
    render(view(20));
    expect(rentsShown()).toEqual(rents(5));

    fireEvent.click(more(15));

    expect(rentsShown()).toEqual(rents(20));
    expect(screen.queryByRole("button", { name: /^Ver \d+ más$/ })).toBeNull();
    expect(document.activeElement).toBe(
      within(cards()[5]!).getByRole("heading", { level: 2 }),
    );
  });

  it("offers nothing when five or fewer fit, and one more for six", () => {
    const { unmount } = render(view(5));
    expect(screen.queryByRole("button", { name: /^Ver \d+ más$/ })).toBeNull();
    unmount();

    render(view(6));
    expect(more(1)).toBeDefined();
  });

  it("says that a paid list takes no credit for more", () => {
    const { unmount } = render(view(6));
    expect(screen.queryByText("No usa créditos.")).toBeNull();
    unmount();

    render(view(6, never, true));
    expect(screen.getByText("No usa créditos.")).toBeDefined();
  });

  it("asks the AI about the first five only, before and after", () => {
    const explain = vi.fn<Explain>(never);
    render(view(20, explain, false, false));

    fireEvent.click(more(15));

    expect(explain).toHaveBeenCalledTimes(1);
    expect(explain.mock.calls[0]![0]).toHaveLength(5);
    const busy = cards().map(
      (card) => card.querySelector("[aria-busy=true]") !== null,
    );
    expect(busy).toEqual([...Array(5).fill(true), ...Array(15).fill(false)]);
    expect(cards()[5]!.textContent).not.toContain("…");
  });

  it("keeps the rest open on a refresh and closes it for other homes", () => {
    const { rerender } = render(view(20));
    fireEvent.click(more(15));

    rerender(view(20));
    expect(cards()).toHaveLength(20);

    rerender(view(8));
    expect(cards()).toHaveLength(5);
    expect(more(3)).toBeDefined();
  });

  it("asks for no photo of a home it does not show", () => {
    const listings: SharedHome[] = Array.from({ length: 6 }, (_, n) => ({
      id: `source/${n}`,
      facts: {
        ...best.facts,
        rent: { amount: 1000 + n, currency: "PEN" },
      },
      source: { url: null },
      sharedBy: "Inmobiliaria de Prueba",
      photos: {
        first: `/fotos/home${n}/0123456789abcdef`,
        total: 1,
        rest: [],
      },
    }));
    render(<Matches matches={list(listings)} currency="PEN" explain={never} />);
    const asked = () => document.body.innerHTML.includes("home5");

    expect(asked()).toBe(false);
    fireEvent.click(more(1));
    expect(asked()).toBe(true);
  });
});

describe("a shared home's address", () => {
  const address = "Av. Inventada 123";
  const linkName =
    "Abrir en Google Maps, aviso 1. Sale de encaja, en otra pestaña";
  const coordinates = {
    latitude: -12.000001,
    longitude: -77.000002,
    approximate: false,
  };
  const shared = (stated: Partial<SharedHome> = {}): SharedHome => ({
    id: "source/1",
    facts: home("shared", complete).facts,
    source: { url: null },
    sharedBy: "Fuente inventada",
    ...stated,
  });
  const queryOf = (link: HTMLElement) =>
    new URL(link.getAttribute("href")!).searchParams.get("query");
  const mapLinks = () => screen.queryAllByRole("link", { name: /Google Maps/ });

  it("is under the title with a link that leaves encaja", () => {
    show([shared({ address })], never);

    const [card] = cards();
    expect(card!.textContent).toContain("Depa en Av. Inventada 123");
    expect(card!.textContent).toContain(`Dirección del aviso: ${address}`);
    const link = screen.getByRole("link", { name: linkName });
    expect(queryOf(link)).toBe(`${address}, Lince`);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer nofollow");
    expect(
      document.querySelector(
        'iframe, script, [src*="google"], [srcset*="google"]',
      ),
    ).toBeNull();
  });

  it("opens the coordinates of a home with no address", () => {
    show([shared({ coordinates })], never);

    expect(cards()[0]!.textContent).toContain("Dirección: no indicado");
    const link = screen.getByRole("link", { name: linkName });
    expect(queryOf(link)).toBe("-12.000001,-77.000002");
  });

  it("says when the place is approximate", () => {
    show(
      [shared({ coordinates: { ...coordinates, approximate: true } })],
      never,
    );

    expect(mapLinks()[0]!.textContent).toContain("(lugar aproximado)");
  });

  it("says no indicado once, with no link, and keeps the home's place", () => {
    show([shared(), shared({ id: "source/2", address })], never);

    const [first, second] = cards();
    expect(first!.textContent).toContain("Dirección: no indicado");
    expect(first!.textContent!.match(/dirección/gi)).toHaveLength(1);
    expect(within(first!).queryByRole("link", { name: /Maps/ })).toBeNull();
    expect(second!.textContent).toContain(address);
  });

  it("has no line on the renter's own listing", () => {
    show([best], never);

    expect(cards()[0]!.textContent).not.toMatch(/dirección/i);
    expect(mapLinks()).toEqual([]);
  });
});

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

  it("puts what the person asked for before the other facts", () => {
    show([best], never);

    const details = cards()[0]!.querySelector("details")!;
    const [asked, others] = details
      .textContent!.split("Datos del aviso")[1]!
      .split("Ver más datos");
    for (const row of ["AlquilerS/ 1,800", "Dormitorios2", "BalcónSí"]) {
      expect(asked).toContain(row);
      expect(others).not.toContain(row);
    }
    expect(others).toContain("Estacionamiento");
    expect(asked).not.toContain("Estacionamiento");
  });

  it("keeps the equipment the person did not ask for", () => {
    const equipped = home("equipped", {
      ...complete,
      furnished: true,
      fridge: true,
      washingMachine: false,
    });
    show([equipped], never, true, { ...needs, furnished: nice });

    const [asked, others] = cards()[0]!
      .querySelector("details")!
      .textContent!.split("Datos del aviso")[1]!
      .split("Ver más datos");
    expect(asked).toMatch(/Equipamiento.*moblado/);
    expect(others).toMatch(/refrigeradora/i);
    expect(others).toMatch(/lavadora/i);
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

describe("the photo in the tile", () => {
  const tileOf = (card: HTMLElement) => card.querySelector("svg");

  function shared(total: number): SharedHome {
    return {
      id: "extracto/home1",
      facts: best.facts,
      source: { url: null },
      sharedBy: "Inmobiliaria de Prueba",
      photos: {
        first: "/fotos/home1/0123456789abcdef",
        total,
        rest: Array.from(
          { length: total - 1 },
          (_, index) => `/fotos/home1/${String(index).padStart(16, "0")}`,
        ),
      },
    };
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  it("says which home it is, loads near the screen and only from encaja", () => {
    show([shared(12)], never);

    const photo = screen.getByRole("img", {
      name: "Foto del aviso 1, Depa de 2\u00a0dormitorios",
    });
    const addresses = photo
      .getAttribute("srcset")!
      .split(", ")
      .map((candidate) => candidate.split(" ")[0]);
    expect(photo.getAttribute("loading")).toBe("lazy");
    expect(
      addresses.every((address) =>
        /^\/fotos\/home1\/0123456789abcdef\/\d+$/.test(address!),
      ),
    ).toBe(true);
    expect(tileOf(cards()[0]!)).not.toBeNull();
  });

  it("asks only for widths of at most 60 KB", () => {
    const { imageSizes = [], deviceSizes = [] } = nextConfig.images!;
    const weights = [...imageSizes, ...deviceSizes].map(
      (width) => photoRules.sizes.get(`${width}`)?.bytes,
    );

    expect(weights).toEqual([60_000, 60_000]);
  });

  it.each([
    [1, "Ver detalles y foto"],
    [12, "Ver detalles y 12 fotos"],
  ])("counts %i in the link to the details", (total, label) => {
    show([shared(total)], never);

    expect(screen.getByText(label).closest("summary")).not.toBeNull();
  });

  it("leaves the tile and no text when the photo fails", () => {
    show([shared(12)], never);

    fireEvent.error(screen.getByRole("img"));

    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(tileOf(cards()[0]!)).not.toBeNull();
  });

  it("uncovers the tile when the photo takes too long", () => {
    vi.useFakeTimers();
    show([shared(12)], never);
    const isCovered = () => screen.getByRole("img").matches(".bg-line");
    expect(isCovered()).toBe(true);

    act(() => vi.advanceTimersByTime(matchConfig.photoPatienceMs));

    expect(isCovered()).toBe(false);
  });

  it("shows a home without photos as before", () => {
    show([best], never);

    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByText("Ver detalles")).toBeDefined();
  });
});

describe("room labels and facts", () => {
  it("labels all four kinds and shows advertiser condition and room facts", () => {
    const privateRoom = home("priv", {
      homeKind: "private_room",
      district: "San Isidro",
      rent: { amount: 950, currency: "PEN" },
      bedrooms: null,
      bathroom: "private",
      billsIncluded: "all",
      furnished: true,
      petsAllowed: false,
      minimumStayMonths: 6,
      currentHousemates: 2,
      maxOccupants: 3,
      tenantPreference: "solo mujeres",
    });
    const sharedRoom = home("shr", {
      homeKind: "shared_room",
      district: "Lince",
      rent: { amount: 600, currency: "PEN" },
      maintenance: null,
      bedrooms: null,
      bathroom: "shared",
      furnished: null,
      petsAllowed: null,
    });
    const unclear = home("unc", {
      homeKind: null,
      district: "Miraflores",
      rent: { amount: 1300, currency: "PEN" },
    });
    const whole = home("wh", {
      homeKind: "whole_home",
      district: "Jesús María",
      rent: { amount: 2350, currency: "PEN" },
    });
    const eitherNeeds: Needs = {
      budget: { maxMonthly: 2400, currency: "PEN", priority: "must" },
      districts: {
        slugs: ["san-isidro", "lince", "miraflores", "jesus-maria"],
        priority: "must",
      },
      homeKind: "either",
    };
    const { result } = rankListings({
      needs: eitherNeeds,
      listings: [privateRoom, sharedRoom, unclear, whole],
      districts: [
        { slug: "san-isidro", name: "San Isidro" },
        { slug: "lince", name: "Lince" },
        { slug: "miraflores", name: "Miraflores" },
        { slug: "jesus-maria", name: "Jesús María" },
      ],
      rate: null,
    });
    if (result.status !== "ranked") throw new Error("expected ranked");

    render(
      <Matches
        matches={result.matches}
        currency="PEN"
        askedKind="either"
        explain={never}
      />,
    );

    expect(
      screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent),
    ).toEqual(
      expect.arrayContaining([
        "Habitación privada en San Isidro",
        "Habitación compartida en Lince",
        "Tipo por confirmar, 2\u00a0dormitorios",
        "Depa de 2\u00a0dormitorios",
      ]),
    );
    expect(screen.getByText("solo mujeres").tagName).toBe("STRONG");
    expect(
      screen.getByText(
        (_, node) =>
          node?.tagName === "P" &&
          node.textContent === "El aviso pide: solo mujeres.",
      ),
    ).toBeDefined();
    expect(screen.getByText("6 meses")).toBeDefined();
    expect(screen.getByText("2 (máximo 3)")).toBeDefined();
    expect(screen.getByText("Privado")).toBeDefined();
    expect(screen.getByText(/Depa entero o habitación, área/)).toBeDefined();
    expect(
      screen.queryByText("Por confirmar: si es un depa entero"),
    ).toBeNull();
  });

  it("shows kind confirmation notice for unknown kind in a whole-home search", () => {
    const unclear = home("unc", { homeKind: null, district: "Miraflores" });
    const wholeNeeds: Needs = {
      budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
      districts: { slugs: ["miraflores"], priority: "must" },
    };
    const { result } = rankListings({
      needs: wholeNeeds,
      listings: [unclear],
      districts: [{ slug: "miraflores", name: "Miraflores" }],
      rate: null,
    });
    if (result.status !== "ranked") throw new Error("expected ranked");

    render(
      <Matches
        matches={result.matches}
        currency="PEN"
        askedKind={undefined}
        explain={never}
      />,
    );

    expect(
      screen.getByText("Por confirmar: si es un depa entero"),
    ).toBeDefined();
    expect(
      screen.getByText("Depa entero (obligatorio): no indicado"),
    ).toBeDefined();
  });
});
