import { formatMoney } from "@/modules/listings/fact-rows";
import {
  rentalHeading,
  saleHeading,
  withDistrictAndPrice,
} from "@/modules/listings/home-title";
import { listingTitle } from "@/modules/listings/saved-listings";
import type { RankedListing } from "@/modules/shortlist/schema";
import type { SaleMatch } from "@/modules/shortlist/sale-schema";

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
  return sharedBy(name) ?? "Guardado por ti";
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

const headings = { sale: "En venta", rent: "En alquiler" };

export function buyingGroups(
  sales: SaleMatch[],
  rentals: RankedListing[],
  chosen: string[],
): PickerGroup[] {
  const saleGroup = sales.map(saleOption);
  const rentGroup = rentals.map(rentalOption);
  const holds = (homes: PickerHome[]) =>
    homes.some(({ id }) => chosen.includes(id));
  return [
    {
      heading: headings.sale,
      homes: saleGroup,
      ...(holds(rentGroup) && {
        blocked:
          "No se comparan con un alquiler. Para elegirlos, quita los que están en alquiler.",
      }),
    },
    {
      heading: headings.rent,
      homes: rentGroup,
      ...(holds(saleGroup) && {
        blocked:
          "No se comparan con una venta. Para elegirlos, quita los que están en venta.",
      }),
    },
  ].filter(({ homes }) => homes.length > 0);
}

export const mixedMessage =
  "No se puede comparar una venta con un alquiler. Elige solo ventas o solo alquileres. No se cobró nada.";

export const sameHomeMessage =
  "Elegiste avisos que son de la misma vivienda. Revisa tu selección. No se cobró nada.";
