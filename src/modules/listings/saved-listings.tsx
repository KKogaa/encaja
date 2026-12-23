import { detailRows, formatMoney } from "./fact-rows";
import { ListingFacts } from "./listing-facts";
import type { Facts, Listing } from "./schema";

function title({ district, rent }: Facts): string {
  return [
    district ?? "Distrito no indicado",
    rent ? formatMoney(rent) : "alquiler no indicado",
  ].join(" · ");
}

export function SavedListings({
  listings,
  place,
}: {
  listings: Listing[];
  place: string;
}) {
  if (listings.length === 0) return null;
  const items = listings.map(({ facts, source }, position) => (
    <li key={position}>
      <details className="py-3">
        <summary className="cursor-pointer font-medium">{title(facts)}</summary>
        <div className="pt-2">
          <ListingFacts rows={detailRows(facts)} url={source.url} />
        </div>
      </details>
    </li>
  ));
  return (
    <section aria-label="Tus avisos" className="space-y-1">
      <h2 className="font-semibold">Tus avisos</h2>
      <p className="text-sm">{place}</p>
      <ul className="divide-y divide-current/15">{items.reverse()}</ul>
    </section>
  );
}
