import { formatMoney } from "@/modules/listings/fact-rows";
import {
  rentalHeading,
  saleHeading,
  withDistrictAndPrice,
} from "@/modules/listings/home-title";
import { listingTitle } from "@/modules/listings/saved-listings";
import type { RankedListing } from "@/modules/shortlist/schema";
import type { SaleMatch } from "@/modules/shortlist/sale-schema";
import {
  extractoProjectsSourceId,
  extractoSalesSourceId,
} from "@/modules/shared-listings/schema";

export type PickerHome = {
  id: string;
  title: string;
  detail?: string;
  photo?: string;
};

export type PickerGroup = {
  heading?: string;
  blocked?: string;
  homes: PickerHome[];
};

function sharedBy(name: string | undefined): string | undefined {
  return name === undefined ? undefined : `Compartido por ${name}`;
}

function sharedPhoto(home: RankedListing): string | undefined {
  return home.sharedBy === undefined ? undefined : home.photos?.first;
}

function savedOrSharedBy(name: string | undefined): string {
  return sharedBy(name) ?? "Agregado por ti";
}

function sharedAddress(home: RankedListing): string | undefined {
  return home.sharedBy === undefined ? undefined : home.address;
}

export function rentalHomes(homes: RankedListing[]): PickerHome[] {
  return homes.map((home) => ({
    id: home.id ?? "",
    title: listingTitle(home.facts, sharedAddress(home)),
    detail: sharedBy(home.sharedBy),
    photo: sharedPhoto(home),
  }));
}

function saleOption({ listing, totalPrice }: SaleMatch): PickerHome {
  const { salePrice } = listing.facts;
  const price =
    totalPrice.status === "known"
      ? formatMoney({
          amount: Math.round(totalPrice.amount),
          currency: totalPrice.currency,
        })
      : salePrice
        ? formatMoney(salePrice)
        : "Precio no indicado";
  return {
    id: listing.id,
    title: withDistrictAndPrice(
      saleHeading(listing.facts),
      listing.facts.district,
      price,
    ),
    detail: savedOrSharedBy(listing.sharedBy),
  };
}

function rentalOption(home: RankedListing): PickerHome {
  const { id, facts, sharedBy: name } = home;
  const rent = facts.rent
    ? `${formatMoney(facts.rent)} al mes`
    : "Alquiler no indicado";
  return {
    id: id ?? "",
    title: withDistrictAndPrice(
      rentalHeading(facts, sharedAddress(home)),
      facts.district,
      rent,
    ),
    detail: savedOrSharedBy(name),
    photo: sharedPhoto(home),
  };
}

const headings = {
  sale: {
    saved: "Guardados en venta",
    all: "En venta",
    other: "Otras opciones en venta",
  },
  rent: {
    saved: "Guardados en alquiler",
    all: "En alquiler",
    other: "Otras opciones en alquiler",
  },
};

function splitSaved<Home extends object>(
  homes: Home[],
  idOf: (home: Home) => string | undefined,
  savedIds: string[],
): { saved: Home[]; others: Home[] } {
  const byId = new Map(homes.map((home) => [idOf(home), home]));
  const saved = savedIds.flatMap((id) => byId.get(id) ?? []);
  const chosen = new Set(saved);
  return { saved, others: homes.filter((home) => !chosen.has(home)) };
}

function withHomes(groups: PickerGroup[]): PickerGroup[] {
  return groups.filter(({ homes }) => homes.length > 0);
}

export function rentalGroups(
  homes: RankedListing[],
  savedIds: string[],
): PickerGroup[] {
  const { saved, others } = splitSaved(homes, ({ id }) => id, savedIds);
  if (saved.length === 0) return [{ homes: rentalHomes(others) }];
  return withHomes([
    { heading: headings.rent.saved, homes: rentalHomes(saved) },
    { heading: "Otras opciones", homes: rentalHomes(others) },
  ]);
}

const blockedMessages = {
  sale: "No se comparan con una venta. Para elegirlos, quita los que están en venta.",
  rent: "No se comparan con un alquiler. Para elegirlos, quita los que están en alquiler.",
};

function blockGroups(
  groups: PickerGroup[],
  message: string,
  blocked: boolean,
): PickerGroup[] {
  if (!blocked) return groups;
  return groups.map((group, position) => ({
    ...group,
    blocked: position === 0 ? message : "",
  }));
}

export function buyingGroups(
  sales: SaleMatch[],
  rentals: RankedListing[],
  chosen: string[],
  savedIds: string[] = [],
): PickerGroup[] {
  const sale = splitSaved(sales, ({ listing }) => listing.id, savedIds);
  const rent = splitSaved(rentals, ({ id }) => id, savedIds);
  const anySaved = sale.saved.length + rent.saved.length > 0;
  const saleGroups = withHomes([
    { heading: headings.sale.saved, homes: sale.saved.map(saleOption) },
    {
      heading: anySaved ? headings.sale.other : headings.sale.all,
      homes: sale.others.map(saleOption),
    },
  ]);
  const rentGroups = withHomes([
    { heading: headings.rent.saved, homes: rent.saved.map(rentalOption) },
    {
      heading: anySaved ? headings.rent.other : headings.rent.all,
      homes: rent.others.map(rentalOption),
    },
  ]);
  const holds = (groups: PickerGroup[]) =>
    groups.some(({ homes }) => homes.some(({ id }) => chosen.includes(id)));
  // A "cannot be mixed" note shows once, on the first group it blocks.
  const saleShown = blockGroups(
    saleGroups,
    blockedMessages.rent,
    holds(rentGroups),
  );
  const rentShown = blockGroups(
    rentGroups,
    blockedMessages.sale,
    holds(saleGroups),
  );
  const [savedSales, otherSales] = sale.saved.length
    ? [saleShown.slice(0, 1), saleShown.slice(1)]
    : [[], saleShown];
  const [savedRents, otherRents] = rent.saved.length
    ? [rentShown.slice(0, 1), rentShown.slice(1)]
    : [[], rentShown];
  return [...savedSales, ...savedRents, ...otherSales, ...otherRents];
}

export function savedNotes(savedIds: string[], buys: boolean): string[] {
  const holds = (sourceId: string) =>
    savedIds.some((id) => id.startsWith(`${sourceId}/`));
  return [
    holds(extractoProjectsSourceId) &&
      "Los proyectos guardados no se comparan.",
    !buys &&
      holds(extractoSalesSourceId) &&
      "Los guardados en venta se comparan en una búsqueda para comprar.",
  ].filter((note) => note !== false);
}

export const mixedMessage =
  "No se puede comparar una venta con un alquiler. Elige solo ventas o solo alquileres. No se cobró nada.";

export const sameHomeMessage =
  "Elegiste avisos que son de la misma vivienda. Revisa tu selección. No se cobró nada.";
