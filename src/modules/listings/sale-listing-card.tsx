import { Card } from "@/components/card";
import { saleTitle } from "@/modules/shortlist/sale-rows";
import { ListingFacts } from "./listing-facts";
import {
  saleFactRows,
  salePriceText,
  saleProvidedNote,
} from "./sale-fact-rows";
import type { SaleListing } from "./sale-listing";

export function SaleListingCard({ listing }: { listing: SaleListing }) {
  const { facts, source } = listing;
  return (
    <Card className="py-3">
      <p className="w-fit rounded-control bg-primary px-2 text-sm font-bold text-on-primary">
        En venta
      </p>
      <h2>{saleTitle(facts)}</h2>
      <p className="text-sm text-muted">Precio total</p>
      <p
        className={
          facts.salePrice
            ? "font-display text-[1.75rem] leading-[1.05] font-bold"
            : "text-muted italic"
        }
      >
        {salePriceText(facts)}
      </p>
      <ListingFacts
        rows={saleFactRows(facts)}
        url={source.url}
        note={saleProvidedNote(listing)}
      />
    </Card>
  );
}
