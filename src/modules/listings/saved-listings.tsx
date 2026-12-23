import Link from "next/link";
import { detailRows, formatMoney, providedNote } from "./fact-rows";
import { ListingFacts } from "./listing-facts";
import type { Facts, Listing } from "./schema";

export function listingTitle({ district, rent }: Facts): string {
  return [
    district ?? "Distrito no indicado",
    rent ? formatMoney(rent) : "alquiler no indicado",
  ].join(" · ");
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
      <details className="py-3">
        <summary className="cursor-pointer font-medium">
          {listingTitle(listing.facts)}
        </summary>
        <div className="space-y-2 pt-2">
          <ListingFacts
            rows={detailRows(listing.facts)}
            url={listing.source.url}
            note={providedNote(listing)}
          />
          <button
            type="button"
            onClick={() => onCorrect(position)}
            className="py-2 underline"
          >
            Corregir datos
          </button>
        </div>
      </details>
    </li>
  ));
  return (
    <section aria-label="Tus avisos" className="space-y-1">
      <h2 className="font-semibold">Tus avisos</h2>
      <p className="text-sm">{place}</p>
      <ul className="divide-y divide-current/15">{items.reverse()}</ul>
      <Link href="/opciones" className="block py-2 text-center underline">
        Ver mis opciones
      </Link>
    </section>
  );
}
