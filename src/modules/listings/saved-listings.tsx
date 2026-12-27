import { Card } from "@/components/card";
import { Hint } from "@/components/field";
import { TextButton, TextLink } from "@/components/link";
import {
  detailRows,
  featureRows,
  formatMoney,
  providedNote,
} from "./fact-rows";
import { homeTitle, isRoom } from "./home-kind";
import { ListingFacts } from "./listing-facts";
import type { Facts, Listing } from "./schema";

export function listingTitle({ district, rent, homeKind }: Facts): string {
  const place = isRoom(homeKind)
    ? homeTitle(homeKind, district)
    : (district ?? "Distrito no indicado");
  return [place, rent ? formatMoney(rent) : "alquiler no indicado"].join(" · ");
}

export function SavedListings({
  listings,
  place,
  onCorrect,
}: {
  listings: Listing[];
  place: string;
  onCorrect: (position: number) => void;
}) {
  if (listings.length === 0) return null;
  const items = listings.map((listing, position) => (
    <li key={position}>
      <details>
        <summary className="min-h-11 cursor-pointer py-3 font-semibold">
          {listingTitle(listing.facts)}
        </summary>
        <div className="space-y-2 pb-3">
          <ListingFacts
            rows={[...detailRows(listing.facts), ...featureRows(listing.facts)]}
            url={listing.source.url}
            note={providedNote(listing)}
          />
          <TextButton type="button" onClick={() => onCorrect(position)}>
            Corregir datos
          </TextButton>
        </div>
      </details>
    </li>
  ));
  return (
    <section aria-label="Tus avisos" className="space-y-1">
      <h2>Tus avisos</h2>
      <Hint>{place}</Hint>
      <Card className="py-1 md:py-1">
        <ul className="divide-y divide-line">{items.reverse()}</ul>
      </Card>
      <TextLink href="/opciones" layout="centered">
        Ver mis opciones
      </TextLink>
    </section>
  );
}
