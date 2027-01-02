import { Button, ButtonLink } from "@/components/button";
import { Card } from "@/components/card";
import { Hint } from "@/components/field";
import { Disclosure } from "./disclosure";
import {
  detailRows,
  featureRows,
  formatMoney,
  providedNote,
} from "./fact-rows";
import { rentalHeading, withDistrictAndPrice } from "./home-title";
import { ListingFacts } from "./listing-facts";
import {
  saleFactRows,
  saleListingTitle,
  saleProvidedNote,
} from "./sale-fact-rows";
import type { SaleListing } from "./sale-listing";
import type { Facts, Listing } from "./schema";

export function listingTitle(facts: Facts, address?: string | null): string {
  const rent = facts.rent ? formatMoney(facts.rent) : "alquiler no indicado";
  return withDistrictAndPrice(
    rentalHeading(facts, address),
    facts.district,
    rent,
  );
}

function SavedSale({
  listing,
  onCorrect,
}: {
  listing: SaleListing;
  onCorrect: () => void;
}) {
  return (
    <li>
      <Disclosure title={saleListingTitle(listing.facts)}>
        <div className="space-y-2 pb-3">
          <ListingFacts
            rows={saleFactRows(listing.facts)}
            url={listing.source.url}
            note={saleProvidedNote(listing)}
          />
          <Button type="button" kind="quiet" icon="pencil" onClick={onCorrect}>
            Corregir datos
          </Button>
        </div>
      </Disclosure>
    </li>
  );
}

export function SavedListings({
  listings,
  sales,
  place,
  onCorrect,
  onCorrectSale,
}: {
  listings: Listing[];
  sales: SaleListing[];
  place: string;
  onCorrect: (position: number) => void;
  onCorrectSale: (position: number) => void;
}) {
  if (listings.length + sales.length === 0) return null;
  const items = listings.map((listing, position) => (
    <li key={position}>
      <Disclosure title={listingTitle(listing.facts)}>
        <div className="space-y-2 pb-3">
          <ListingFacts
            rows={[...detailRows(listing.facts), ...featureRows(listing.facts)]}
            url={listing.source.url}
            note={providedNote(listing)}
          />
          <Button
            type="button"
            kind="quiet"
            icon="pencil"
            onClick={() => onCorrect(position)}
          >
            Corregir datos
          </Button>
        </div>
      </Disclosure>
    </li>
  ));
  return (
    <div className="space-y-2">
      <Card as="section" aria-label="Tus avisos">
        <h2>Tus avisos</h2>
        <Hint>{place}</Hint>
        <ul className="mt-2.5 -mb-2 divide-y divide-line border-t border-line">
          {sales
            .map((listing, position) => (
              <SavedSale
                key={`sale-${position}`}
                listing={listing}
                onCorrect={() => onCorrectSale(position)}
              />
            ))
            .reverse()}
          {items.reverse()}
        </ul>
      </Card>
      <div className="flex justify-center md:justify-start">
        <ButtonLink href="/opciones" kind="quiet" className="ml-0 md:-ml-3">
          Ver mis opciones
        </ButtonLink>
      </div>
    </div>
  );
}
